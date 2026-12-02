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

export async function buildGameUpdatePatch(
  db: D1Database,
  game: Game,
  body: UpdateGameRequest
): Promise<{ patch?: GameMetadataPatch; conflictError?: string }> {
  const patch: GameMetadataPatch = {};
  if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
  if (body.description !== undefined) patch.description = body.description?.trim() || null;
  if (body.thumbnailUrl !== undefined) patch.thumbnailUrl = body.thumbnailUrl?.trim() || null;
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
  body: PublishVersionRequest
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
  if (body.description !== undefined) patch.description = body.description?.trim() || null;
  if (body.thumbnailUrl !== undefined) patch.thumbnailUrl = body.thumbnailUrl?.trim() || null;
  if (hasSettingsOrMeta) {
    Object.assign(patch, extractGameMetaFromSettings(manifestSettings, body));
  }
  return patch;
}
