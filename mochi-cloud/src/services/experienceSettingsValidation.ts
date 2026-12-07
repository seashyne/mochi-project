// Validation and normalization for Experience Settings across Drafts, Games, and Team Create DO.

import type { ExperiencePlayability } from '../types/api';

export const EXPERIENCE_GENRES = [
  'All Genres',
  'Obby & Parkour',
  'Adventure',
  'Roleplay',
  'Simulator',
  'Action & Combat',
  'Racing',
  'Horror',
  'Social Hangout'
] as const;

const GENRE_SET = new Set<string>(EXPERIENCE_GENRES);
const PLAYABILITY_SET = new Set<ExperiencePlayability>(['public', 'friends', 'private']);
const AVATAR_SET = new Set(['player_choice', 'standard', 'stylized']);
const CAMERA_SET = new Set(['classic', 'lock_first_person', 'orbital']);
const CHAT_SET = new Set(['both', 'classic', 'bubble', 'disabled']);

export const DEFAULT_EXPERIENCE_SETTINGS = {
  genre: 'All Genres',
  playableDevices: { desktop: true, mobile: true, tablet: true, gamepad: true },
  playability: 'public' as ExperiencePlayability,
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

export function isSafePlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  for (const key of Object.keys(value)) {
    if (key.startsWith('__') || key === 'constructor' || key === 'prototype') return false;
  }
  return true;
}

export function hasUnsafeNestedKeys(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (Array.isArray(value)) return value.some(hasUnsafeNestedKeys);
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('__') || k === 'constructor' || k === 'prototype') return true;
    if (hasUnsafeNestedKeys(v)) return true;
  }
  return false;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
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
  raw: unknown,
  base?: Record<string, unknown>
): Record<string, unknown> {
  const d = DEFAULT_EXPERIENCE_SETTINGS;
  const mergedBase = isSafePlainObject(base) ? base : {};
  const src: Record<string, unknown> = isSafePlainObject(raw)
    ? { ...mergedBase, ...raw }
    : { ...mergedBase };

  const baseDev = isSafePlainObject(mergedBase.playableDevices) ? mergedBase.playableDevices : {};
  const rawDev = isSafePlainObject(src.playableDevices) ? src.playableDevices : {};
  const dev = { ...baseDev, ...rawDev };

  const minZoom = Number(clampNum(src.cameraMinZoom, 0.5, 10, d.cameraMinZoom).toFixed(1));
  const maxZoom = Number(clampNum(src.cameraMaxZoom, Math.max(minZoom + 1, 6), 80, d.cameraMaxZoom).toFixed(1));

  return {
    genre: typeof src.genre === 'string' && GENRE_SET.has(src.genre) ? src.genre : d.genre,
    playableDevices: {
      desktop: boolVal(dev.desktop, d.playableDevices.desktop),
      mobile: boolVal(dev.mobile, d.playableDevices.mobile),
      tablet: boolVal(dev.tablet, d.playableDevices.tablet),
      gamepad: boolVal(dev.gamepad, d.playableDevices.gamepad)
    },
    playability: typeof src.playability === 'string' && PLAYABILITY_SET.has(src.playability as ExperiencePlayability)
      ? (src.playability as ExperiencePlayability)
      : d.playability,
    maxPlayers: Math.round(clampNum(src.maxPlayers, 1, 60, d.maxPlayers)),
    allowPrivateServers: boolVal(src.allowPrivateServers, d.allowPrivateServers),
    allowCopying: boolVal(src.allowCopying, d.allowCopying),
    gravity: Number(clampNum(src.gravity, 4, 40, d.gravity).toFixed(1)),
    walkSpeed: Number(clampNum(src.walkSpeed, 3, 24, d.walkSpeed).toFixed(1)),
    sprintMultiplier: Number(clampNum(src.sprintMultiplier, 1.0, 2.5, d.sprintMultiplier).toFixed(2)),
    jumpPower: Number(clampNum(src.jumpPower, 4, 24, d.jumpPower).toFixed(1)),
    maxSlopeAngle: Math.round(clampNum(src.maxSlopeAngle, 20, 70, d.maxSlopeAngle)),
    respawnTimeSec: Math.round(clampNum(src.respawnTimeSec, 0, 10, d.respawnTimeSec)),
    fallRespawnY: Math.round(clampNum(src.fallRespawnY, -200, -5, d.fallRespawnY)),
    avatarType: typeof src.avatarType === 'string' && AVATAR_SET.has(src.avatarType) ? src.avatarType : d.avatarType,
    avatarScale: Number(clampNum(src.avatarScale, 0.5, 2.0, d.avatarScale).toFixed(2)),
    allowPlayerCollisions: boolVal(src.allowPlayerCollisions, d.allowPlayerCollisions),
    cameraMode: typeof src.cameraMode === 'string' && CAMERA_SET.has(src.cameraMode) ? src.cameraMode : d.cameraMode,
    cameraMinZoom: minZoom,
    cameraMaxZoom: maxZoom,
    allowShiftLock: boolVal(src.allowShiftLock, d.allowShiftLock),
    allowHttpRequests: boolVal(src.allowHttpRequests, d.allowHttpRequests),
    allowThirdPartySales: boolVal(src.allowThirdPartySales, d.allowThirdPartySales),
    allowStudioApiAccess: boolVal(src.allowStudioApiAccess, d.allowStudioApiAccess),
    voiceChatEnabled: boolVal(src.voiceChatEnabled, d.voiceChatEnabled),
    textChatMode: typeof src.textChatMode === 'string' && CHAT_SET.has(src.textChatMode) ? src.textChatMode : d.textChatMode,
    paidAccessEnabled: boolVal(src.paidAccessEnabled, d.paidAccessEnabled),
    paidAccessPrice: Math.round(clampNum(src.paidAccessPrice, 0, 100000, d.paidAccessPrice)),
    allowDeveloperProducts: boolVal(src.allowDeveloperProducts, d.allowDeveloperProducts),
    allowGamePasses: boolVal(src.allowGamePasses, d.allowGamePasses)
  };
}

export function extractGameMetaFromSettings(
  settings: unknown,
  overrides?: {
    playability?: unknown;
    maxPlayers?: unknown;
    genre?: unknown;
    allowPrivateServers?: unknown;
  }
): {
  playability: ExperiencePlayability;
  maxPlayers: number;
  genre: string;
  allowPrivateServers: boolean;
} {
  const base = normalizeExperienceSettings(settings);
  const merged = normalizeExperienceSettings({
    ...base,
    ...(overrides?.playability !== undefined ? { playability: overrides.playability } : {}),
    ...(overrides?.maxPlayers !== undefined ? { maxPlayers: overrides.maxPlayers } : {}),
    ...(overrides?.genre !== undefined ? { genre: overrides.genre } : {}),
    ...(overrides?.allowPrivateServers !== undefined
      ? { allowPrivateServers: overrides.allowPrivateServers }
      : {})
  });
  return {
    playability: merged.playability as ExperiencePlayability,
    maxPlayers: merged.maxPlayers as number,
    genre: merged.genre as string,
    allowPrivateServers: merged.allowPrivateServers as boolean
  };
}
