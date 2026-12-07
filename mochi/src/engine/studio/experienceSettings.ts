// Per-Experience settings contract (Basic Info, Permissions, World & Physics,
// Avatar & Camera, Security, and Monetization) persisted in `.mochi` archives
// and published manifests, and applied live during Playtest & Player Runtime.

export type ExperienceGenre =
  | 'All Genres'
  | 'Obby & Parkour'
  | 'Adventure'
  | 'Roleplay'
  | 'Simulator'
  | 'Action & Combat'
  | 'Racing'
  | 'Horror'
  | 'Social Hangout';

export type ExperiencePlayability = 'public' | 'friends' | 'private';
export type ExperienceAvatarType = 'player_choice' | 'standard' | 'stylized';
export type ExperienceCameraMode = 'classic' | 'lock_first_person' | 'orbital';
export type ExperienceTextChatMode = 'both' | 'classic' | 'bubble' | 'disabled';

export interface ExperienceDevices {
  desktop: boolean;
  mobile: boolean;
  tablet: boolean;
  gamepad: boolean;
}

export interface ExperienceSettings {
  genre: ExperienceGenre;
  playableDevices: ExperienceDevices;
  playability: ExperiencePlayability;
  maxPlayers: number;
  allowPrivateServers: boolean;
  allowCopying: boolean;
  gravity: number;
  walkSpeed: number;
  sprintMultiplier: number;
  jumpPower: number;
  maxSlopeAngle: number;
  respawnTimeSec: number;
  fallRespawnY: number;
  avatarType: ExperienceAvatarType;
  avatarScale: number;
  allowPlayerCollisions: boolean;
  cameraMode: ExperienceCameraMode;
  cameraMinZoom: number;
  cameraMaxZoom: number;
  allowShiftLock: boolean;
  allowHttpRequests: boolean;
  allowThirdPartySales: boolean;
  allowStudioApiAccess: boolean;
  voiceChatEnabled: boolean;
  textChatMode: ExperienceTextChatMode;
  paidAccessEnabled: boolean;
  paidAccessPrice: number;
  allowDeveloperProducts: boolean;
  allowGamePasses: boolean;
}

export const EXPERIENCE_GENRES: ExperienceGenre[] = [
  'All Genres',
  'Obby & Parkour',
  'Adventure',
  'Roleplay',
  'Simulator',
  'Action & Combat',
  'Racing',
  'Horror',
  'Social Hangout'
];

export const DEFAULT_EXPERIENCE_SETTINGS: ExperienceSettings = {
  genre: 'All Genres',
  playableDevices: { desktop: true, mobile: true, tablet: true, gamepad: true },
  playability: 'public',
  maxPlayers: 16,
  allowPrivateServers: true,
  allowCopying: false,
  gravity: 18.0,
  walkSpeed: 7.5,
  sprintMultiplier: 1.55,
  jumpPower: 10.5,
  maxSlopeAngle: 45,
  respawnTimeSec: 3,
  fallRespawnY: -40,
  avatarType: 'player_choice',
  avatarScale: 1.0,
  allowPlayerCollisions: true,
  cameraMode: 'classic',
  cameraMinZoom: 2.0,
  cameraMaxZoom: 22.0,
  allowShiftLock: true,
  allowHttpRequests: false,
  allowThirdPartySales: false,
  allowStudioApiAccess: true,
  voiceChatEnabled: false,
  textChatMode: 'both',
  paidAccessEnabled: false,
  paidAccessPrice: 25,
  allowDeveloperProducts: true,
  allowGamePasses: true
};

export interface PhysicsPresetDef {
  id: 'classic' | 'realistic' | 'low_gravity' | 'arcade_obby';
  label: string;
  subtitle: string;
  patch: Pick<ExperienceSettings, 'gravity' | 'walkSpeed' | 'sprintMultiplier' | 'jumpPower' | 'maxSlopeAngle'>;
}

export const EXPERIENCE_PHYSICS_PRESETS: PhysicsPresetDef[] = [
  {
    id: 'classic',
    label: 'Classic Mochi',
    subtitle: 'Balanced platforming & movement',
    patch: { gravity: 18.0, walkSpeed: 7.5, sprintMultiplier: 1.55, jumpPower: 10.5, maxSlopeAngle: 45 }
  },
  {
    id: 'arcade_obby',
    label: 'Arcade Obby',
    subtitle: 'Snappy high-jump obstacle courses',
    patch: { gravity: 22.0, walkSpeed: 9.0, sprintMultiplier: 1.45, jumpPower: 12.8, maxSlopeAngle: 50 }
  },
  {
    id: 'realistic',
    label: 'Realistic',
    subtitle: 'Earth gravity & grounded pacing',
    patch: { gravity: 9.8, walkSpeed: 5.5, sprintMultiplier: 1.6, jumpPower: 6.4, maxSlopeAngle: 38 }
  },
  {
    id: 'low_gravity',
    label: 'Low Gravity',
    subtitle: 'Floaty moon / space leaps',
    patch: { gravity: 6.5, walkSpeed: 8.0, sprintMultiplier: 1.5, jumpPower: 10.0, maxSlopeAngle: 55 }
  }
];

const GENRE_SET = new Set<string>(EXPERIENCE_GENRES);
const PLAYABILITY_SET = new Set<ExperiencePlayability>(['public', 'friends', 'private']);
const AVATAR_SET = new Set<ExperienceAvatarType>(['player_choice', 'standard', 'stylized']);
const CAMERA_SET = new Set<ExperienceCameraMode>(['classic', 'lock_first_person', 'orbital']);
const CHAT_SET = new Set<ExperienceTextChatMode>(['both', 'classic', 'bubble', 'disabled']);

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  if (
    v === null ||
    v === undefined ||
    typeof v === 'boolean' ||
    typeof v === 'object' ||
    typeof v === 'symbol' ||
    typeof v === 'bigint' ||
    (typeof v === 'string' && !v.trim())
  ) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function boolVal(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function normalizeExperienceSettings(
  raw?: Partial<ExperienceSettings> | Record<string, unknown> | null
): ExperienceSettings {
  const d = DEFAULT_EXPERIENCE_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return { ...d, playableDevices: { ...d.playableDevices } };
  }
  const src = raw as Record<string, unknown>;
  const rawDevices =
    src.playableDevices && typeof src.playableDevices === 'object'
      ? (src.playableDevices as Record<string, unknown>)
      : {};
  const minZoom = Number(clamp(src.cameraMinZoom, 0.5, 10, d.cameraMinZoom).toFixed(1));
  const maxZoom = Number(clamp(src.cameraMaxZoom, Math.max(minZoom + 1, 6), 80, d.cameraMaxZoom).toFixed(1));
  return {
    genre: typeof src.genre === 'string' && GENRE_SET.has(src.genre) ? (src.genre as ExperienceGenre) : d.genre,
    playableDevices: {
      desktop: boolVal(rawDevices.desktop, d.playableDevices.desktop),
      mobile: boolVal(rawDevices.mobile, d.playableDevices.mobile),
      tablet: boolVal(rawDevices.tablet, d.playableDevices.tablet),
      gamepad: boolVal(rawDevices.gamepad, d.playableDevices.gamepad)
    },
    playability: typeof src.playability === 'string' && PLAYABILITY_SET.has(src.playability as ExperiencePlayability)
      ? (src.playability as ExperiencePlayability)
      : d.playability,
    maxPlayers: Math.round(clamp(src.maxPlayers, 1, 60, d.maxPlayers)),
    allowPrivateServers: boolVal(src.allowPrivateServers, d.allowPrivateServers),
    allowCopying: boolVal(src.allowCopying, d.allowCopying),
    gravity: Number(clamp(src.gravity, 4, 40, d.gravity).toFixed(1)),
    walkSpeed: Number(clamp(src.walkSpeed, 3, 24, d.walkSpeed).toFixed(1)),
    sprintMultiplier: Number(clamp(src.sprintMultiplier, 1.0, 2.5, d.sprintMultiplier).toFixed(2)),
    jumpPower: Number(clamp(src.jumpPower, 4, 24, d.jumpPower).toFixed(1)),
    maxSlopeAngle: Math.round(clamp(src.maxSlopeAngle, 20, 70, d.maxSlopeAngle)),
    respawnTimeSec: Math.round(clamp(src.respawnTimeSec, 0, 10, d.respawnTimeSec)),
    fallRespawnY: Math.round(clamp(src.fallRespawnY, -200, -5, d.fallRespawnY)),
    avatarType: typeof src.avatarType === 'string' && AVATAR_SET.has(src.avatarType as ExperienceAvatarType)
      ? (src.avatarType as ExperienceAvatarType)
      : d.avatarType,
    avatarScale: Number(clamp(src.avatarScale, 0.5, 2.0, d.avatarScale).toFixed(2)),
    allowPlayerCollisions: boolVal(src.allowPlayerCollisions, d.allowPlayerCollisions),
    cameraMode: typeof src.cameraMode === 'string' && CAMERA_SET.has(src.cameraMode as ExperienceCameraMode)
      ? (src.cameraMode as ExperienceCameraMode)
      : d.cameraMode,
    cameraMinZoom: minZoom,
    cameraMaxZoom: maxZoom,
    allowShiftLock: boolVal(src.allowShiftLock, d.allowShiftLock),
    allowHttpRequests: boolVal(src.allowHttpRequests, d.allowHttpRequests),
    allowThirdPartySales: boolVal(src.allowThirdPartySales, d.allowThirdPartySales),
    allowStudioApiAccess: boolVal(src.allowStudioApiAccess, d.allowStudioApiAccess),
    voiceChatEnabled: boolVal(src.voiceChatEnabled, d.voiceChatEnabled),
    textChatMode: typeof src.textChatMode === 'string' && CHAT_SET.has(src.textChatMode as ExperienceTextChatMode)
      ? (src.textChatMode as ExperienceTextChatMode)
      : d.textChatMode,
    paidAccessEnabled: boolVal(src.paidAccessEnabled, d.paidAccessEnabled),
    paidAccessPrice: Math.round(clamp(src.paidAccessPrice, 0, 100000, d.paidAccessPrice)),
    allowDeveloperProducts: boolVal(src.allowDeveloperProducts, d.allowDeveloperProducts),
    allowGamePasses: boolVal(src.allowGamePasses, d.allowGamePasses)
  };
}

export function parseExperienceSettings(raw: unknown): ExperienceSettings {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return normalizeExperienceSettings(parsed);
    } catch {
      return normalizeExperienceSettings(null);
    }
  }
  return normalizeExperienceSettings((raw as Record<string, unknown> | null) ?? null);
}
