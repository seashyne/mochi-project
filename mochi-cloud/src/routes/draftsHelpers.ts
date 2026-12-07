// Validation and R2 hydration helpers for Studio Project Drafts routes.

import { MochiEnv } from '../types/env';
import { StudioDraftRecord } from '../services/draftDb';

const OPTIONAL_DRAFT_STRING_FIELDS = [
  'id',
  'versionNumber',
  'gameVersion',
  'publishVersion',
  'publishedVersionId',
  'gameId',
  'description',
  'slug'
] as const;

export function cleanOptionalDraftString(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() || null : null;
}

export function validateOptionalDraftStringFields(
  body: Record<string, unknown>
): string | null {
  for (const field of OPTIONAL_DRAFT_STRING_FIELDS) {
    const val = body[field];
    if (val !== undefined && val !== null && typeof val !== 'string') {
      return `Invalid field type: ${field} must be a string`;
    }
  }
  if (typeof body.id === 'string' && !body.id.trim()) {
    return 'Invalid field: id must be a non-empty string';
  }
  return null;
}

export async function hydrateDraftManifest(
  env: MochiEnv,
  draft: StudioDraftRecord
): Promise<StudioDraftRecord> {
  if (!draft.manifestKey || draft.manifestJson) return draft;
  const bucket = env.ASSETS as R2Bucket | undefined;
  if (!bucket || typeof bucket.get !== 'function') return draft;
  const object = await bucket.get(draft.manifestKey);
  if (!object) return draft;
  return { ...draft, manifestJson: await object.text() };
}
