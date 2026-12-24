// Metadata extraction, slug, and manifest validation helpers for the Games router.

import type { MochiEnv } from '../types/env';
import type { Game, PublishVersionRequest, UpdateGameRequest } from '../types/api';
import { findGameByIdOrSlug, type GameMetadataPatch } from '../services/db';
import { extractGameMetaFromSettings, isSafePlainObject } from '../services/experienceSettingsValidation';
import { inspectManifest } from '../services/manifestValidation';
import { d1AccessRefLookup, validateAccessRefs } from '../services/assetRefs';
import { validateManifestAssets } from '../services/manifestAssets';

export function slugifyGameTitle(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function resolveUniqueGameSlug(
  db: D1Database,
  requestedSlug: string | undefined,
  title: string
): Promise<string> {
  let baseSlug = requestedSlug ? slugifyGameTitle(requestedSlug) : slugifyGameTitle(title);
  if (!baseSlug) {
    baseSlug = `game-${Math.random().toString(36).substring(2, 8)}`;
  }
  const existing = await findGameByIdOrSlug(db, baseSlug);
  return existing ? `${baseSlug}-${Math.random().toString(36).substring(2, 6)}` : baseSlug;
}

export async function validatePublishManifest(
  env: MochiEnv,
  user: { id: string; role?: string | null },
  manifestJson: string
): Promise<{ status: 400; body: Record<string, unknown> } | null> {
  const inspection = inspectManifest(manifestJson);
  if (!inspection.valid) {
    const syntaxError = inspection.errors.some(
      (entry) => entry.includes('not valid JSON') || entry.includes('must be a JSON object')
    );
    return {
      status: 400,
      body: {
        error: syntaxError ? 'manifestJson must be valid JSON' : 'Invalid game manifest',
        details: inspection.errors,
        manifestVersion: inspection.manifestVersion
      }
    };
  }

  if (inspection.manifestVersion === '2.0') {
    const errors = await validateManifestAssets(env, manifestJson);
    if (errors.length) {
      return {
        status: 400,
        body: {
          error: 'Invalid game asset references',
          details: errors,
          manifestVersion: inspection.manifestVersion
        }
      };
    }
  }

  const accessErrors = await validateAccessRefs(
    d1AccessRefLookup(env.DB),
    manifestJson,
    { userId: user.id, role: user.role ?? null, shareTokenHash: null }
  );
  if (accessErrors.length) {
    return { status: 400, body: { error: 'Invalid asset references', details: accessErrors } };
  }

  return null;
}

export function validateOptionalGameStringFields(
  body: Record<string, unknown>,
  fields: readonly string[] = ['description', 'thumbnailUrl']
): string | null {
  for (const field of fields) {
    const val = body[field];
    if (val !== undefined && val !== null && typeof val !== 'string') {
      return `Invalid field type: ${field} must be a string`;
    }
    if (field === 'previewVideoUrl' && typeof val === 'string' && val.trim()) {
      const trimmed = val.trim();
      if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
        return 'previewVideoUrl must be a valid HTTP(S) or relative media URL';
      }
    }
  }
  return null;
}

function applyOptionalStringPatch(
  patch: GameMetadataPatch,
  body: { description?: unknown; thumbnailUrl?: unknown; previewVideoUrl?: unknown }
): void {
  if (body.description === null) {
    patch.description = null;
  } else if (typeof body.description === 'string') {
    patch.description = body.description.trim() || null;
  }
  if (body.thumbnailUrl === null) {
    patch.thumbnailUrl = null;
  } else if (typeof body.thumbnailUrl === 'string') {
    patch.thumbnailUrl = body.thumbnailUrl.trim() || null;
  }
  if (body.previewVideoUrl === null) {
    patch.previewVideoUrl = null;
  } else if (typeof body.previewVideoUrl === 'string') {
    patch.previewVideoUrl = body.previewVideoUrl.trim() || null;
  }
}

export async function buildGameUpdatePatch(
  db: D1Database,
  game: Game,
  body: UpdateGameRequest
): Promise<{ patch?: GameMetadataPatch; conflictError?: string }> {
  const patch: GameMetadataPatch = {};
  if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
  applyOptionalStringPatch(patch, body);
  if (typeof body.slug === 'string' && body.slug.trim()) {
    const cleanSlug = slugifyGameTitle(body.slug);
    if (cleanSlug && cleanSlug !== game.slug) {
      const collision = await findGameByIdOrSlug(db, cleanSlug);
      if (collision && collision.id !== game.id) {
        return { conflictError: 'Slug is already in use' };
      }
      patch.slug = cleanSlug;
    }
  }
  const hasMetaOverride =
    body.playability !== undefined ||
    body.maxPlayers !== undefined ||
    body.genre !== undefined ||
    body.allowPrivateServers !== undefined;
  if (hasMetaOverride) {
    Object.assign(
      patch,
      extractGameMetaFromSettings(
        {
          playability: game.playability,
          maxPlayers: game.maxPlayers,
          genre: game.genre,
          allowPrivateServers: game.allowPrivateServers
        },
        body
      )
    );
  }
  return { patch };
}

export function buildPublishMetadataPatch(
  manifestJson: string,
  body: PublishVersionRequest,
  existingGame?: Pick<Game, 'playability' | 'maxPlayers' | 'genre' | 'allowPrivateServers'>
): GameMetadataPatch {
  let parsedManifest: unknown = null;
  try {
    parsedManifest = JSON.parse(manifestJson);
  } catch {
    parsedManifest = null;
  }
  const manifestSettings = isSafePlainObject(parsedManifest)
    ? parsedManifest.experienceSettings
    : undefined;
  const hasSettingsOrMeta =
    manifestSettings !== undefined ||
    body.playability !== undefined ||
    body.maxPlayers !== undefined ||
    body.genre !== undefined ||
    body.allowPrivateServers !== undefined;
  const patch: GameMetadataPatch = {};
  if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
  applyOptionalStringPatch(patch, body);
  if (hasSettingsOrMeta) {
    const seededBase = existingGame
      ? {
          playability: existingGame.playability,
          maxPlayers: existingGame.maxPlayers,
          genre: existingGame.genre,
          allowPrivateServers: existingGame.allowPrivateServers
        }
      : {};
    const mergedSettings = isSafePlainObject(manifestSettings)
      ? { ...seededBase, ...manifestSettings }
      : existingGame
        ? seededBase
        : manifestSettings;
    Object.assign(patch, extractGameMetaFromSettings(mergedSettings, body));
  }
  return patch;
}
