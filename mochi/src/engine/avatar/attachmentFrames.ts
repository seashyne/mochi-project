// Slot-to-frame mapping for the 6-part rig. Frames are the existing part
// groups, so an accessory follows shoulder/hip pivots and rig proportions
// without adding a second skeleton or touching physics.

import type * as THREE from 'three';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';

export const SLOT_PARTS: Record<string, HumanoidPart[]> = {
  hat: ['head'],
  hair: ['head'],
  face: ['head'],
  shirt: ['torso'],
  back: ['torso'],
  pants: ['leftLeg', 'rightLeg'],
  wrist: ['leftArm', 'rightArm'],
  waist: ['torso']
};

export function attachmentFrames(
  avatar: HumanoidAvatarInstance,
  slot: string
): THREE.Group[] {
  const parts = SLOT_PARTS[slot] ?? [];
  return parts.map((part) => avatar.parts[part]).filter(Boolean);
}
