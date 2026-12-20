// Loads the shared R6 animation library. Target naming lives in the single
// rig contract; this module only fetches, validates and picks a surface.

import { validateClip, type MochiAnimationClip } from '../animation/clip';
import { remapClipToSurface } from '../avatar/rigContract';

export const R6_LIBRARY_URL = '/animations/mochi-animations.json';

/** Fetches the shipped library and refuses malformed clips. */
export async function loadR6Library(): Promise<MochiAnimationClip[]> {
  const response = await fetch(R6_LIBRARY_URL);
  if (!response.ok) throw new Error(`Animation library request failed (${response.status})`);
  const data = await response.json() as Record<string, MochiAnimationClip>;
  const clips = Object.values(data);
  if (!clips.length) throw new Error('Animation library is empty');
  for (const clip of clips) {
    const errors = validateClip(clip);
    if (errors.length) throw new Error(`${clip.id}: ${errors[0]}`);
  }
  return clips;
}

/** Re-targets one clip onto a Studio character rig, preserving its keyframes. */
export function remapR6Clip(clip: MochiAnimationClip, rigObjectId: string): MochiAnimationClip {
  return {
    ...remapClipToSurface(clip, 'studio', rigObjectId),
    id: `${clip.id}_${rigObjectId}`
  };
}

/** Re-targets one clip onto the player avatar's `avatar/<part>` emote path. */
export function toAvatarEmoteClip(clip: MochiAnimationClip): MochiAnimationClip {
  return remapClipToSurface(clip, 'player');
}
