// Procedural 3D avatar emotes (M31): wave, dance, cheer, and 360 spin.

import type { HumanoidAvatarInstance } from './avatarBuilder';

export interface AvatarEmoteDef {
  id: string;
  label: string;
  durationSec: number;
}

export const STARTER_EMOTES: AvatarEmoteDef[] = [
  { id: 'emote_wave', label: 'Wave', durationSec: 2.0 },
  { id: 'emote_dance', label: 'Dance', durationSec: 3.2 },
  { id: 'emote_cheer', label: 'Cheer', durationSec: 2.2 },
  { id: 'emote_spin', label: 'Spin', durationSec: 1.4 }
];

export function stepEmoteAnimation(
  avatar: HumanoidAvatarInstance,
  emoteId: string,
  elapsedSec: number
): void {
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
  }
}
