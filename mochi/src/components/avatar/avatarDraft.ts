// Pure draft model for the full 10-slot avatar customizer, body parts, and quick-wheel emotes.

import type { AccessoryKind, BodyPartId, UpdateAvatarRequest, UserAvatar } from '../../api/types';
import { DEFAULT_AVATAR_COLORS, type UserAvatarColors } from '../../engine/avatar/avatarBuilder';

export type WearableSlotField =
  | 'hatId' | 'hairId' | 'faceId' | 'shirtId' | 'pantsId'
  | 'backId' | 'skinId' | 'headDecalId' | 'wristId' | 'waistId';

export interface AvatarDraft extends UserAvatarColors {
  hairId: string;
  faceId: string;
  pantsId: string;
  backId: string;
  hatId: string;
  shirtId: string;
  skinId: string;
  headDecalId: string;
  wristId: string;
  waistId: string;
  partIds: Partial<Record<BodyPartId, string>>;
  emoteIds: string[];
}

export const CLOTHING_KINDS: ReadonlyArray<AccessoryKind> = ['shirt', 'pants', 'skin', 'headDecal'];
export const GEAR_KINDS: ReadonlyArray<AccessoryKind> = ['hat', 'hair', 'face', 'back', 'wrist', 'waist'];
export const ALL_WEARABLE_KINDS: ReadonlyArray<AccessoryKind> = [...CLOTHING_KINDS, ...GEAR_KINDS];

export const UNIFIED_SKIN_TONES: ReadonlyArray<string> = [
  '#fde2d0', '#f6d5b0', '#f0be96', '#d9a074',
  '#b57c52', '#7c4e2d', '#fcd34d', '#d4d8e0',
  '#93c5fd', '#86efac'
];

export function slotFieldForKind(kind: AccessoryKind): WearableSlotField {
  return `${kind}Id` as WearableSlotField;
}

export function toAvatarDraft(avatar: UserAvatar | null): AvatarDraft {
  return {
    headColor: avatar?.headColor || DEFAULT_AVATAR_COLORS.headColor,
    torsoColor: avatar?.torsoColor || DEFAULT_AVATAR_COLORS.torsoColor,
    leftArmColor: avatar?.leftArmColor || DEFAULT_AVATAR_COLORS.leftArmColor,
    rightArmColor: avatar?.rightArmColor || DEFAULT_AVATAR_COLORS.rightArmColor,
    leftLegColor: avatar?.leftLegColor || DEFAULT_AVATAR_COLORS.leftLegColor,
    rightLegColor: avatar?.rightLegColor || DEFAULT_AVATAR_COLORS.rightLegColor,
    hatId: avatar?.hatId || '',
    hairId: avatar?.hairId || '',
    faceId: avatar?.faceId || '',
    shirtId: avatar?.shirtId || '',
    pantsId: avatar?.pantsId || '',
    backId: avatar?.backId || '',
    skinId: avatar?.skinId || '',
    headDecalId: avatar?.headDecalId || '',
    wristId: avatar?.wristId || '',
    waistId: avatar?.waistId || '',
    partIds: { ...(avatar?.partIds ?? {}) },
    emoteIds: Array.isArray(avatar?.emoteIds) ? [...avatar.emoteIds].slice(0, 4) : []
  };
}

export function isDraftDirty(draft: AvatarDraft, saved: UserAvatar | null): boolean {
  return JSON.stringify(draft) !== JSON.stringify(toAvatarDraft(saved));
}

export function toUpdateRequest(draft: AvatarDraft): UpdateAvatarRequest {
  return {
    headColor: draft.headColor,
    torsoColor: draft.torsoColor,
    leftArmColor: draft.leftArmColor,
    rightArmColor: draft.rightArmColor,
    leftLegColor: draft.leftLegColor,
    rightLegColor: draft.rightLegColor,
    hatId: draft.hatId || '',
    hairId: draft.hairId || '',
    faceId: draft.faceId || '',
    shirtId: draft.shirtId || '',
    pantsId: draft.pantsId || '',
    backId: draft.backId || '',
    skinId: draft.skinId || '',
    headDecalId: draft.headDecalId || '',
    wristId: draft.wristId || '',
    waistId: draft.waistId || '',
    partIds: draft.partIds,
    emoteIds: draft.emoteIds.slice(0, 4)
  };
}
