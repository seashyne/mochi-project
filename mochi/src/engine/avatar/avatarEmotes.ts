// Procedural & keyframed 3D avatar emotes (M31/M35): wave, dance, cheer, spin, and custom clips.

import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';
import { validateClip, type MochiAnimationClip } from '../animation/clip';
import { applySampledTransform, sampleClipTracks } from '../animation/sampling';

export interface AvatarEmoteDef {
  id: string;
  label: string;
  durationSec: number;
}

export interface AvatarBoneTarget {
  target: `avatar/${HumanoidPart}`;
  part: HumanoidPart;
  label: string;
}

export const AVATAR_BONE_TARGETS: ReadonlyArray<AvatarBoneTarget> = [
  { target: 'avatar/head', part: 'head', label: 'Head' },
  { target: 'avatar/torso', part: 'torso', label: 'Torso' },
  { target: 'avatar/leftArm', part: 'leftArm', label: 'Left Arm' },
  { target: 'avatar/rightArm', part: 'rightArm', label: 'Right Arm' },
  { target: 'avatar/leftLeg', part: 'leftLeg', label: 'Left Leg' },
  { target: 'avatar/rightLeg', part: 'rightLeg', label: 'Right Leg' }
];

export interface SerializedAvatarEmote {
  format: 'mochi-emote-v1';
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  tracks: MochiAnimationClip['tracks'];
  valid: boolean;
}

export const STARTER_EMOTES: AvatarEmoteDef[] = [
  { id: 'emote_wave', label: 'Wave', durationSec: 2.0 },
  { id: 'emote_dance', label: 'Dance', durationSec: 3.2 },
  { id: 'emote_cheer', label: 'Cheer', durationSec: 2.2 },
  { id: 'emote_spin', label: 'Spin', durationSec: 1.4 },
  { id: 'emote_salute', label: 'Salute', durationSec: 2.0 },
  { id: 'emote_backflip', label: 'Victory Flip', durationSec: 1.5 }
];

const BONE_PARTS = new Set<string>(AVATAR_BONE_TARGETS.map((entry) => entry.part));

export function sampleCustomEmotePose(
  avatar: HumanoidAvatarInstance,
  clip: MochiAnimationClip,
  elapsedSec: number
): void {
  const safeDuration = clip.duration > 0 ? clip.duration : 1;
  const sampleTime = clip.loop
    ? ((elapsedSec % safeDuration) + safeDuration) % safeDuration
    : Math.max(0, Math.min(safeDuration, elapsedSec));

  const sampled = sampleClipTracks(clip.tracks, sampleTime);
  for (let i = 0; i < clip.tracks.length; i += 1) {
    const track = clip.tracks[i];
    if (!track.target.startsWith('avatar/')) continue;
    const partName = track.target.slice('avatar/'.length);
    if (!BONE_PARTS.has(partName)) continue;
    const boneGroup = avatar.parts[partName as HumanoidPart];
    if (!boneGroup) continue;
    applySampledTransform(boneGroup, sampled[i]);
  }
}

export function serializeClipAsEmote(clip: MochiAnimationClip): string {
  const avatarTracks = clip.tracks.filter((track) => track.target.startsWith('avatar/'));
  const tracks = avatarTracks.length > 0 ? avatarTracks : clip.tracks;
  const payload: SerializedAvatarEmote = {
    format: 'mochi-emote-v1',
    id: clip.id,
    name: clip.name,
    duration: clip.duration,
    loop: clip.loop,
    tracks,
    valid: validateClip({ ...clip, tracks }).length === 0
  };
  return JSON.stringify(payload, null, 2);
}

export function stepEmoteAnimation(
  avatar: HumanoidAvatarInstance,
  emoteId: string,
  elapsedSec: number,
  customClips?: ReadonlyArray<MochiAnimationClip>
): void {
  const customClip = customClips?.find((clip) => clip.id === emoteId);
  if (customClip) {
    sampleCustomEmotePose(avatar, customClip, elapsedSec);
    return;
  }
  const { leftArm, rightArm, leftLeg, rightLeg, torso, head } = avatar.parts;
  const s = elapsedSec;
  avatar.root.rotation.y = 0;
  head.rotation.z = 0;
  torso.rotation.z = 0;

  if (emoteId.includes('wave')) {
    rightArm.rotation.x = -Math.PI * 0.85;
    rightArm.rotation.z = -0.3 + Math.sin(s * 9) * 0.35;
    leftArm.rotation.x = 0.1;
    head.rotation.z = Math.sin(s * 4) * 0.08;
    return;
  }
  if (emoteId.includes('dance')) {
    const beat = Math.sin(s * 7);
    leftArm.rotation.x = -0.8 + beat * 0.6;
    rightArm.rotation.x = -0.8 - beat * 0.6;
    leftLeg.rotation.x = beat * 0.35;
    rightLeg.rotation.x = -beat * 0.35;
    torso.rotation.z = beat * 0.12;
    return;
  }
  if (emoteId.includes('cheer')) {
    leftArm.rotation.x = -Math.PI * 0.9 + Math.sin(s * 10) * 0.2;
    rightArm.rotation.x = -Math.PI * 0.9 - Math.sin(s * 10) * 0.2;
    leftLeg.rotation.x = -0.25;
    rightLeg.rotation.x = 0.25;
    return;
  }
  if (emoteId.includes('spin')) {
    avatar.root.rotation.y = (s / 1.4) * Math.PI * 2;
    leftArm.rotation.z = 0.8;
    rightArm.rotation.z = -0.8;
    return;
  }
  if (emoteId.includes('salute')) {
    rightArm.rotation.x = -Math.PI * 0.72;
    rightArm.rotation.z = 0.42;
    leftArm.rotation.x = 0.08;
    leftArm.rotation.z = 0.05;
    head.rotation.z = -0.04;
    return;
  }
  if (emoteId.includes('backflip') || emoteId.includes('flip')) {
    const t = Math.min(1, s / 1.5);
    torso.rotation.x = -t * Math.PI * 2;
    leftArm.rotation.x = -Math.PI * 0.65;
    rightArm.rotation.x = -Math.PI * 0.65;
    leftLeg.rotation.x = 0.45;
    rightLeg.rotation.x = 0.45;
  }
}
