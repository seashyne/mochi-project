// User 3D avatar domain model and database row mapping

export const BODY_PARTS = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

export interface UserAvatar {
  userId: string;
  modelType: 'humanoid_v1';
  headColor: string;
  torsoColor: string;
  leftArmColor: string;
  rightArmColor: string;
  leftLegColor: string;
  rightLegColor: string;
  hatId?: string;
  shirtId?: string;
  pantsId?: string;
  faceId?: string;
  hairId?: string;
  backId?: string;
  skinId?: string;
  headDecalId?: string;
  wristId?: string;
  waistId?: string;
  partIds?: Partial<Record<BodyPart, string>>;
  emoteIds?: string[];
  emotePackId?: string;
  updatedAt: string;
}

export type UpdateAvatarInput = Partial<Omit<UserAvatar, 'userId' | 'updatedAt'>>;

export const DEFAULT_STARTER_AVATAR: Omit<UserAvatar, 'userId' | 'updatedAt'> = {
  modelType: 'humanoid_v1',
  headColor: '#fcd34d',
  torsoColor: '#0284c7',
  leftArmColor: '#fcd34d',
  rightArmColor: '#fcd34d',
  leftLegColor: '#1e293b',
  rightLegColor: '#1e293b',
  emoteIds: []
};

export function parsePartIds(json?: string | null): Partial<Record<BodyPart, string>> {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const result: Partial<Record<BodyPart, string>> = {};
    for (const part of BODY_PARTS) {
      if (typeof parsed[part] === 'string') result[part] = parsed[part] as string;
    }
    return result;
  } catch {
    return {};
  }
}

export interface UserAvatarRow {
  user_id: string;
  model_type: string;
  head_color: string;
  torso_color: string;
  left_arm_color: string;
  right_arm_color: string;
  left_leg_color: string;
  right_leg_color: string;
  hat_id?: string | null;
  shirt_id?: string | null;
  pants_id?: string | null;
  face_id?: string | null;
  hair_id?: string | null;
  back_id?: string | null;
  skin_id?: string | null;
  head_decal_id?: string | null;
  wrist_id?: string | null;
  waist_id?: string | null;
  part_ids?: string | null;
  emote_ids?: string | null;
  emote_pack_id?: string | null;
  updated_at: string;
}

function parseEmoteIds(jsonString?: string | null): string[] {
  if (!jsonString) return [];
  try {
    const parsed = JSON.parse(jsonString);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Maps raw D1 user_avatars database row to typed UserAvatar domain model
export function mapAvatarRow(row: UserAvatarRow): UserAvatar {
  return {
    userId: row.user_id,
    modelType: (row.model_type as 'humanoid_v1') || 'humanoid_v1',
    headColor: row.head_color,
    torsoColor: row.torso_color,
    leftArmColor: row.left_arm_color,
    rightArmColor: row.right_arm_color,
    leftLegColor: row.left_leg_color,
    rightLegColor: row.right_leg_color,
    hatId: row.hat_id || undefined,
    shirtId: row.shirt_id || undefined,
    pantsId: row.pants_id || undefined,
    faceId: row.face_id || undefined,
    hairId: row.hair_id || undefined,
    backId: row.back_id || undefined,
    skinId: row.skin_id || undefined,
    headDecalId: row.head_decal_id || undefined,
    wristId: row.wrist_id || undefined,
    waistId: row.waist_id || undefined,
    partIds: parsePartIds(row.part_ids),
    emoteIds: parseEmoteIds(row.emote_ids),
    emotePackId: row.emote_pack_id || undefined,
    updatedAt: row.updated_at
  };
}

// Validates 3 or 6 digit hex color strings (e.g. #fcd34d)
export function isValidHexColor(color: unknown): boolean {
  return typeof color === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim());
}
