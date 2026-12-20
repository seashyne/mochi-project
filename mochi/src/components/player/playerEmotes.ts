// Turns registry-backed emote descriptors into wheel entries and playable
// motions. Procedural styles use the avatar emote player; R6 library styles use
// the shipped keyframed clips retargeted to avatar/<part> bones.

import type { AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';
import { STARTER_EMOTES } from '../../engine/avatar/avatarEmotes';
import type { MochiAnimationClip } from '../../engine/animation/clip';

const PROCEDURAL_STYLES: readonly string[] = ['wave', 'dance', 'cheer', 'spin'];
const LIBRARY_STYLES: readonly string[] = ['idle', 'walk', 'run', 'jump', 'sit', 'crawl'];

export interface PlayerEmote {
  id: string;
  label: string;
  motionId: string;
  durationSec: number;
  clips?: MochiAnimationClip[];
}

export interface PlayerEmoteDeps {
  loadLibrary: () => Promise<MochiAnimationClip[]>;
  toPlayerClip: (clip: MochiAnimationClip) => MochiAnimationClip;
}

export function emoteStyle(descriptor: AvatarAssetDescriptor): string | null {
  // Delisted assets stay wearable for their owners; the manifest already gated
  // the id, so only blocked/unknown or non-primitive descriptors are refused.
  if (descriptor.status === 'blocked' || descriptor.status === 'unknown') return null;
  if (descriptor.render?.type !== 'primitive') return null;
  return descriptor.render.style.trim().toLowerCase() || null;
}

export function emoteLabel(descriptor: AvatarAssetDescriptor): string {
  const name = typeof descriptor.name === 'string' ? descriptor.name.trim() : '';
  if (name) return name;
  const readable = descriptor.assetId
    .replace(/^emote[_-]/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return readable || descriptor.assetId;
}

/** Keeps only real, active registered emotes; never invents sample entries. */
export async function buildPlayerEmotes(
  descriptors: AvatarAssetDescriptor[],
  deps: PlayerEmoteDeps
): Promise<PlayerEmote[]> {
  const styles = descriptors.map(emoteStyle);
  const needsLibrary = styles.some((style) => style !== null && LIBRARY_STYLES.includes(style));
  const clips = needsLibrary ? (await deps.loadLibrary()).map(deps.toPlayerClip) : [];
  const entries: PlayerEmote[] = [];

  for (let i = 0; i < descriptors.length; i += 1) {
    const style = styles[i];
    if (!style) continue;
    const base = { id: descriptors[i].assetId, label: emoteLabel(descriptors[i]) };

    if (PROCEDURAL_STYLES.includes(style)) {
      const motion = STARTER_EMOTES.find((emote) => emote.id === `emote_${style}`);
      if (motion) entries.push({ ...base, motionId: motion.id, durationSec: motion.durationSec });
    } else if (LIBRARY_STYLES.includes(style)) {
      const clip = clips.find((entry) => entry.id === `anim_${style}`);
      if (clip) entries.push({ ...base, motionId: clip.id, durationSec: clip.duration, clips });
    }
  }
  return entries;
}
