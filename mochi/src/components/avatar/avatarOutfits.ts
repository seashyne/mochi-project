// Per-user Saved Outfits ("My Looks") manager persisted in localStorage.
// Pure helpers keep SSR safe and cap looks at 12 per user.

import type { AvatarDraft } from './avatarDraft';

export interface SavedAvatarOutfit {
  id: string;
  name: string;
  draft: AvatarDraft;
  savedAt: string;
}

const MAX_OUTFITS = 12;

function storageKey(userId?: string | null): string {
  return `mochi_saved_outfits_${userId || 'guest'}`;
}

export function listSavedOutfits(userId?: string | null): SavedAvatarOutfit[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedAvatarOutfit =>
        Boolean(entry && typeof entry.id === 'string' && typeof entry.name === 'string' && entry.draft)
    );
  } catch {
    return [];
  }
}

function writeSavedOutfits(userId: string | null | undefined, outfits: SavedAvatarOutfit[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(outfits.slice(0, MAX_OUTFITS)));
  } catch {
    // Ignore storage quota or restricted mode errors
  }
}

export function saveOutfit(
  userId: string | null | undefined,
  name: string,
  draft: AvatarDraft
): SavedAvatarOutfit[] {
  const cleanName = name.trim().slice(0, 32);
  if (!cleanName) return listSavedOutfits(userId);
  const next: SavedAvatarOutfit = {
    id: `look_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    draft: {
      ...draft,
      partIds: { ...draft.partIds },
      emoteIds: [...draft.emoteIds]
    },
    savedAt: new Date().toISOString()
  };
  const updated = [next, ...listSavedOutfits(userId)].slice(0, MAX_OUTFITS);
  writeSavedOutfits(userId, updated);
  return updated;
}

export function deleteOutfit(userId: string | null | undefined, outfitId: string): SavedAvatarOutfit[] {
  const updated = listSavedOutfits(userId).filter((item) => item.id !== outfitId);
  writeSavedOutfits(userId, updated);
  return updated;
}
