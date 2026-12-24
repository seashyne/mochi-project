// Character Dummy Rig & Tool Grip schemas, presets, and normalization helpers.

import { EXPLORER_HEAD_SCALE } from '../avatar/explorerGeometry';
import type { StudioVec3 } from './types';
import { DEFAULT_AVATAR_COLORS, type HumanoidPart, type UserAvatarColors } from '../avatar/avatarBuilder';

export type CharacterRigPoseId = 'idle' | 'wave' | 'guard' | 'run' | 'sit' | 'victory';

export interface CharacterRigProportions {
  headScale: number;
  torsoScale: number;
  armLength: number;
  legLength: number;
}

export interface CharacterRigDef {
  colors: UserAvatarColors;
  proportions: CharacterRigProportions;
  pose: CharacterRigPoseId;
  limbRotations?: Partial<Record<HumanoidPart, StudioVec3>>;
}

export const DEFAULT_RIG_PROPORTIONS: CharacterRigProportions = {
  headScale: EXPLORER_HEAD_SCALE,
  torsoScale: 1,
  armLength: 1,
  legLength: 1
};

export const DEFAULT_CHARACTER_RIG: CharacterRigDef = {
  colors: { ...DEFAULT_AVATAR_COLORS },
  proportions: { ...DEFAULT_RIG_PROPORTIONS },
  pose: 'idle',
  limbRotations: {}
};

export const CHARACTER_RIG_POSE_PRESETS: Record<
  CharacterRigPoseId,
  { label: string; rotations: Partial<Record<HumanoidPart, StudioVec3>> }
> = {
  idle: {
    label: 'Idle',
    rotations: {}
  },
  wave: {
    label: 'Wave',
    rotations: {
      rightArm: { x: -2.4, y: 0, z: -0.35 },
      head: { x: 0, y: 0.2, z: 0 }
    }
  },
  guard: {
    label: 'Guard',
    rotations: {
      leftArm: { x: -0.8, y: 0.3, z: 0.2 },
      rightArm: { x: -1.1, y: -0.2, z: -0.15 }
    }
  },
  run: {
    label: 'Run',
    rotations: {
      leftArm: { x: -0.75, y: 0, z: 0 },
      rightArm: { x: 0.75, y: 0, z: 0 },
      leftLeg: { x: 0.7, y: 0, z: 0 },
      rightLeg: { x: -0.7, y: 0, z: 0 }
    }
  },
  sit: {
    label: 'Sit',
    rotations: {
      leftLeg: { x: -1.45, y: 0, z: 0 },
      rightLeg: { x: -1.45, y: 0, z: 0 },
      leftArm: { x: -0.25, y: 0, z: 0 },
      rightArm: { x: -0.25, y: 0, z: 0 }
    }
  },
  victory: {
    label: 'Victory',
    rotations: {
      leftArm: { x: -2.65, y: 0, z: 0.3 },
      rightArm: { x: -2.65, y: 0, z: -0.3 },
      head: { x: -0.15, y: 0, z: 0 }
    }
  }
};

export interface ToolGripPreset {
  id: string;
  label: string;
  gripOffset: StudioVec3;
  gripRotation: StudioVec3;
}

export const TOOL_GRIP_PRESETS: ToolGripPreset[] = [
  { id: 'sword', label: 'Sword', gripOffset: { x: 0, y: -0.78, z: 0.42 }, gripRotation: { x: 0, y: 0, z: 0 } },
  { id: 'torch', label: 'Torch', gripOffset: { x: 0, y: -0.7, z: 0.32 }, gripRotation: { x: -0.35, y: 0, z: 0 } },
  { id: 'wand', label: 'Wand', gripOffset: { x: 0, y: -0.75, z: 0.5 }, gripRotation: { x: 0.25, y: 0, z: 0 } },
  { id: 'blaster', label: 'Blaster', gripOffset: { x: 0, y: -0.72, z: 0.48 }, gripRotation: { x: 0, y: 0, z: 0 } },
  { id: 'shield', label: 'Shield', gripOffset: { x: 0.25, y: -0.6, z: 0.28 }, gripRotation: { x: 0, y: 1.57, z: 0 } }
];

const VALID_POSES = new Set<CharacterRigPoseId>(['idle', 'wave', 'guard', 'run', 'sit', 'victory']);
const RIG_PARTS: HumanoidPart[] = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanColor(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}

export function normalizeCharacterRig(raw: unknown): CharacterRigDef {
  if (!raw || typeof raw !== 'object') {
    return {
      colors: { ...DEFAULT_AVATAR_COLORS },
      proportions: { ...DEFAULT_RIG_PROPORTIONS },
      pose: 'idle',
      limbRotations: {}
    };
  }
  const rec = raw as Record<string, unknown>;
  const c = (rec.colors ?? {}) as Record<string, unknown>;
  const p = (rec.proportions ?? {}) as Record<string, unknown>;
  const rawLimbs = (rec.limbRotations ?? {}) as Record<string, unknown>;
  const limbRotations: Partial<Record<HumanoidPart, StudioVec3>> = {};
  for (const part of RIG_PARTS) {
    const val = rawLimbs[part] as Record<string, unknown> | undefined;
    if (val && typeof val === 'object') {
      limbRotations[part] = {
        x: clamp(val.x, -3.15, 3.15, 0),
        y: clamp(val.y, -3.15, 3.15, 0),
        z: clamp(val.z, -3.15, 3.15, 0)
      };
    }
  }
  return {
    colors: {
      headColor: cleanColor(c.headColor, DEFAULT_AVATAR_COLORS.headColor),
      torsoColor: cleanColor(c.torsoColor, DEFAULT_AVATAR_COLORS.torsoColor),
      leftArmColor: cleanColor(c.leftArmColor, DEFAULT_AVATAR_COLORS.leftArmColor),
      rightArmColor: cleanColor(c.rightArmColor, DEFAULT_AVATAR_COLORS.rightArmColor),
      leftLegColor: cleanColor(c.leftLegColor, DEFAULT_AVATAR_COLORS.leftLegColor),
      rightLegColor: cleanColor(c.rightLegColor, DEFAULT_AVATAR_COLORS.rightLegColor)
    },
    proportions: {
      headScale: clamp(p.headScale, 0.5, 2.2, EXPLORER_HEAD_SCALE),
      torsoScale: clamp(p.torsoScale, 0.5, 2.2, 1),
      armLength: clamp(p.armLength, 0.5, 2.2, 1),
      legLength: clamp(p.legLength, 0.5, 2.2, 1)
    },
    pose: VALID_POSES.has(rec.pose as CharacterRigPoseId) ? (rec.pose as CharacterRigPoseId) : 'idle',
    limbRotations
  };
}
