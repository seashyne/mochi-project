// One rig contract for the whole product: seven canonical bones, one clip
// format, and a single place that translates clip targets for each surface.
// Library clips always use the canonical names; only the final adapter knows
// that the player avatar calls a part `avatar_left_arm` and Studio resolves
// `<objectId>/<partName>`.

import type { MochiAnimationClip } from '../animation/clip';

export const RIG_BONES = ['root', 'torso', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const;
export type RigBone = (typeof RIG_BONES)[number];
export const BODY_PART_NAMES = RIG_BONES.filter((bone) => bone !== 'root') as Exclude<RigBone, 'root'>[];
export type RigSurface = 'glb' | 'player' | 'studio';

export const RIG_GROUP_NAME: Record<Exclude<RigBone, 'root'>, string> = {
  torso: 'avatar_torso',
  head: 'avatar_head',
  leftArm: 'avatar_left_arm',
  rightArm: 'avatar_right_arm',
  leftLeg: 'avatar_left_leg',
  rightLeg: 'avatar_right_leg'
};

function isBone(value: string): value is RigBone {
  return (RIG_BONES as readonly string[]).includes(value);
}

/** Accepts canonical, `avatar/<part>`, `avatar_<part>` and Studio targets. */
export function canonicalBone(target: string, objectId?: string): RigBone | null {
  // A bare Studio object id is the rig root; only callers with that context
  // can recognise it, so it is passed in explicitly.
  if (objectId?.trim() && target === objectId.trim()) return 'root';
  const leaf = target.split('/').pop() ?? '';
  if (isBone(leaf)) return leaf;
  const unprefixed = leaf.startsWith('avatar_') ? leaf.slice('avatar_'.length) : leaf;
  const camel = unprefixed.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
  return isBone(camel) ? camel : null;
}

/** The one translation from canonical bone to a surface's clip target. */
export function targetForBone(surface: RigSurface, bone: RigBone, objectId?: string): string {
  if (surface === 'glb') return bone;
  if (surface === 'studio') {
    if (!objectId?.trim()) throw new Error('Studio rig targets require an object id');
    return bone === 'root' ? objectId.trim() : `${objectId.trim()}/${RIG_GROUP_NAME[bone]}`;
  }
  return bone === 'root' ? 'root' : `avatar/${bone}`;
}

/** Re-targets a library clip onto a surface without changing its keyframes. */
export function remapClipToSurface(
  clip: MochiAnimationClip,
  surface: RigSurface,
  objectId?: string
): MochiAnimationClip {
  return {
    ...clip,
    tracks: clip.tracks.map((track) => {
      const bone = canonicalBone(track.target, objectId);
      return bone ? { ...track, target: targetForBone(surface, bone, objectId) } : track;
    })
  };
}
