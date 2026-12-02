// Persistent in-game graphics, audio, camera, and HUD settings store.
// Shared between the center in-game Escape/Settings modal and the live 3D RuntimeEngine.

import { create } from 'zustand';

export type GraphicsMode = 'auto' | 'manual';
export type HudScaleMode = 'compact' | 'standard' | 'large';
export type CameraLockMode = 'free' | 'follow' | 'shift_lock';

export interface GameSettingsValues {
  graphicsMode: GraphicsMode;
  qualityLevel: number;
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
  bloomIntensity: number;
  targetFps: number;
  showPerfStats: boolean;
  fov: number;
  masterVolume: number;
  masterMuted: boolean;
  sfxVolume: number;
  sfxMuted: boolean;
  musicVolume: number;
  musicMuted: boolean;
  ambientVolume: number;
  ambientMuted: boolean;
  uiVolume: number;
  uiMuted: boolean;
  spatialAudioEnabled: boolean;
  audioOutputDeviceId: string;
  micInputDeviceId: string;
  micMuted: boolean;
  cameraSensitivity: number;
  cameraSmoothing: number;
  invertCameraY: boolean;
  invertCameraX: boolean;
  cameraLockMode: CameraLockMode;
  showTouchPad: boolean;
  hudScale: HudScaleMode;
  showControlHints: boolean;
  showDevConsole: boolean;
  reduceMotion: boolean;
}

export interface GameSettingsStore extends GameSettingsValues {
  updateSettings: (patch: Partial<GameSettingsValues>) => void;
  setQualityLevel: (level: number) => void;
  resetDefaults: () => void;
}

const STORAGE_KEY = 'mochi_game_settings_v1';

export const DEFAULT_GAME_SETTINGS: GameSettingsValues = {
  graphicsMode: 'auto',
  qualityLevel: 7,
  shadowsEnabled: true,
  bloomEnabled: true,
  bloomIntensity: 0.35,
  targetFps: 0,
  showPerfStats: false,
  fov: 60,
  masterVolume: 65,
  masterMuted: false,
  sfxVolume: 100,
  sfxMuted: false,
  musicVolume: 85,
  musicMuted: false,
  ambientVolume: 75,
  ambientMuted: false,
  uiVolume: 80,
  uiMuted: false,
  spatialAudioEnabled: true,
  audioOutputDeviceId: 'default',
  micInputDeviceId: 'default',
  micMuted: false,
  cameraSensitivity: 1.0,
  cameraSmoothing: 12,
  invertCameraY: false,
  invertCameraX: false,
  cameraLockMode: 'free',
  showTouchPad: false,
  hudScale: 'standard',
  showControlHints: false,
  showDevConsole: false,
  reduceMotion: false
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function pickTargetFps(raw: unknown): number {
  return raw === 30 || raw === 60 || raw === 120 || raw === 0 ? raw : 0;
}

export function sanitizeGameSettings(raw?: Partial<GameSettingsValues> | null): GameSettingsValues {
  const input = raw ?? {};
  return {
    graphicsMode: input.graphicsMode === 'manual' ? 'manual' : 'auto',
    qualityLevel: Math.round(clamp(input.qualityLevel ?? DEFAULT_GAME_SETTINGS.qualityLevel, 1, 10)),
    shadowsEnabled: input.shadowsEnabled ?? DEFAULT_GAME_SETTINGS.shadowsEnabled,
    bloomEnabled: input.bloomEnabled ?? DEFAULT_GAME_SETTINGS.bloomEnabled,
    bloomIntensity: Number(clamp(input.bloomIntensity ?? DEFAULT_GAME_SETTINGS.bloomIntensity, 0.2, 1.6).toFixed(2)),
    targetFps: pickTargetFps(input.targetFps),
    showPerfStats: input.showPerfStats ?? DEFAULT_GAME_SETTINGS.showPerfStats,
    fov: Math.round(clamp(input.fov ?? DEFAULT_GAME_SETTINGS.fov, 50, 95)),
    masterVolume: Math.round(clamp(input.masterVolume ?? DEFAULT_GAME_SETTINGS.masterVolume, 0, 100)),
    masterMuted: Boolean(input.masterMuted ?? DEFAULT_GAME_SETTINGS.masterMuted),
    sfxVolume: Math.round(clamp(input.sfxVolume ?? DEFAULT_GAME_SETTINGS.sfxVolume, 0, 100)),
    sfxMuted: Boolean(input.sfxMuted ?? DEFAULT_GAME_SETTINGS.sfxMuted),
    musicVolume: Math.round(clamp(input.musicVolume ?? DEFAULT_GAME_SETTINGS.musicVolume, 0, 100)),
    musicMuted: Boolean(input.musicMuted ?? DEFAULT_GAME_SETTINGS.musicMuted),
    ambientVolume: Math.round(clamp(input.ambientVolume ?? DEFAULT_GAME_SETTINGS.ambientVolume, 0, 100)),
    ambientMuted: Boolean(input.ambientMuted ?? DEFAULT_GAME_SETTINGS.ambientMuted),
    uiVolume: Math.round(clamp(input.uiVolume ?? DEFAULT_GAME_SETTINGS.uiVolume, 0, 100)),
    uiMuted: Boolean(input.uiMuted ?? DEFAULT_GAME_SETTINGS.uiMuted),
    spatialAudioEnabled: input.spatialAudioEnabled ?? DEFAULT_GAME_SETTINGS.spatialAudioEnabled,
    audioOutputDeviceId:
      typeof input.audioOutputDeviceId === 'string' && input.audioOutputDeviceId.trim()
        ? input.audioOutputDeviceId.trim()
        : 'default',
    micInputDeviceId:
      typeof input.micInputDeviceId === 'string' && input.micInputDeviceId.trim()
        ? input.micInputDeviceId.trim()
        : 'default',
    micMuted: Boolean(input.micMuted ?? DEFAULT_GAME_SETTINGS.micMuted),
    cameraSensitivity: Number(
      clamp(input.cameraSensitivity ?? DEFAULT_GAME_SETTINGS.cameraSensitivity, 0.4, 2.0).toFixed(2)
    ),
    cameraSmoothing: Math.round(clamp(input.cameraSmoothing ?? DEFAULT_GAME_SETTINGS.cameraSmoothing, 4, 24)),
    invertCameraY: Boolean(input.invertCameraY ?? DEFAULT_GAME_SETTINGS.invertCameraY),
    invertCameraX: Boolean(input.invertCameraX ?? DEFAULT_GAME_SETTINGS.invertCameraX),
    cameraLockMode:
      input.cameraLockMode === 'follow' || input.cameraLockMode === 'shift_lock'
        ? input.cameraLockMode
        : 'free',
    showTouchPad: Boolean(input.showTouchPad ?? DEFAULT_GAME_SETTINGS.showTouchPad),
    hudScale: input.hudScale === 'compact' || input.hudScale === 'large' ? input.hudScale : 'standard',
    showControlHints: Boolean(input.showControlHints ?? DEFAULT_GAME_SETTINGS.showControlHints),
    showDevConsole: Boolean(input.showDevConsole ?? DEFAULT_GAME_SETTINGS.showDevConsole),
    reduceMotion: Boolean(input.reduceMotion ?? DEFAULT_GAME_SETTINGS.reduceMotion)
  };
}

export function resolveAutoQualityLevel(): number {
  if (typeof navigator === 'undefined') return 7;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  if (coarsePointer || cores <= 4) return 5;
  if (cores >= 10) return 8;
  return 7;
}

export function resolveEffectiveQuality(settings: Pick<GameSettingsValues, 'graphicsMode' | 'qualityLevel'>): number {
  if (settings.graphicsMode === 'auto') return resolveAutoQualityLevel();
  return Math.round(clamp(settings.qualityLevel, 1, 10));
}

function loadInitialSettings(): GameSettingsValues {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_GAME_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    return sanitizeGameSettings(JSON.parse(raw) as Partial<GameSettingsValues>);
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

function persistSettings(values: GameSettingsValues): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Ignore private-mode storage quota errors.
  }
}

function pickValues(state: GameSettingsStore): GameSettingsValues {
  return {
    graphicsMode: state.graphicsMode,
    qualityLevel: state.qualityLevel,
    shadowsEnabled: state.shadowsEnabled,
    bloomEnabled: state.bloomEnabled,
    bloomIntensity: state.bloomIntensity,
    targetFps: state.targetFps,
    showPerfStats: state.showPerfStats,
    fov: state.fov,
    masterVolume: state.masterVolume,
    masterMuted: state.masterMuted,
    sfxVolume: state.sfxVolume,
    sfxMuted: state.sfxMuted,
    musicVolume: state.musicVolume,
    musicMuted: state.musicMuted,
    ambientVolume: state.ambientVolume,
    ambientMuted: state.ambientMuted,
    uiVolume: state.uiVolume,
    uiMuted: state.uiMuted,
    spatialAudioEnabled: state.spatialAudioEnabled,
    audioOutputDeviceId: state.audioOutputDeviceId,
    micInputDeviceId: state.micInputDeviceId,
    micMuted: state.micMuted,
    cameraSensitivity: state.cameraSensitivity,
    cameraSmoothing: state.cameraSmoothing,
    invertCameraY: state.invertCameraY,
    invertCameraX: state.invertCameraX,
    cameraLockMode: state.cameraLockMode,
    showTouchPad: state.showTouchPad,
    hudScale: state.hudScale,
    showControlHints: state.showControlHints,
    showDevConsole: state.showDevConsole,
    reduceMotion: state.reduceMotion
  };
}

export const useGameSettingsStore = create<GameSettingsStore>((set, get) => ({
  ...loadInitialSettings(),

  updateSettings: (patch) => {
    const next = sanitizeGameSettings({ ...pickValues(get()), ...patch });
    persistSettings(next);
    set(next);
  },

  setQualityLevel: (level) => {
    const next = sanitizeGameSettings({
      ...pickValues(get()),
      graphicsMode: 'manual',
      qualityLevel: level
    });
    persistSettings(next);
    set(next);
  },

  resetDefaults: () => {
    const next = { ...DEFAULT_GAME_SETTINGS };
    persistSettings(next);
    set(next);
  }
}));
