// Pure runtime/rendering/audio settings adapter shared cleanly between Player and Studio Playtest.

import * as THREE from 'three';
import type { FollowCamera } from '../camera/followCamera';
import type { PostProcessingPipeline } from '../rendering/PostProcessingPipeline';
import type { AudioBus } from './audioBus';

export type GraphicsMode = 'auto' | 'manual';

export interface EngineSettingsValues {
  graphicsMode: GraphicsMode;
  qualityLevel: number;
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
  bloomIntensity?: number;
  fov: number;
  masterVolume: number;
  masterMuted?: boolean;
  sfxVolume: number;
  sfxMuted?: boolean;
  musicVolume: number;
  musicMuted?: boolean;
  ambientVolume?: number;
  ambientMuted?: boolean;
  uiVolume?: number;
  uiMuted?: boolean;
  spatialAudioEnabled?: boolean;
  invertCameraY?: boolean;
  invertCameraX?: boolean;
  cameraSensitivity: number;
  cameraSmoothing?: number;
}

export interface EngineRenderProfile {
  effectiveLevel: number;
  pixelRatio: number;
  shadows: boolean;
  bloom: boolean;
  farPlane: number;
  maxDrawCalls: number;
  maxTriangles: number;
}

export interface EngineSettingsTargets {
  renderer?: THREE.WebGLRenderer | null;
  camera?: THREE.PerspectiveCamera | null;
  pipeline?: PostProcessingPipeline | null;
  followCamera?: FollowCamera | null;
  audio?: AudioBus | null;
}

const SCALE_TABLE = [0.6, 0.72, 0.85, 0.95, 1.0, 1.15, 1.35, 1.55, 1.8, 2.0] as const;
const FAR_CLIP_TABLE = [160, 200, 250, 320, 400, 520, 660, 820, 1000, 1250] as const;

export function computeEngineRenderProfile(
  settings: Pick<EngineSettingsValues, 'graphicsMode' | 'qualityLevel' | 'shadowsEnabled' | 'bloomEnabled'>,
  devicePixelRatio = 1
): EngineRenderProfile {
  const autoLevel = devicePixelRatio >= 1.5 ? 7 : 5;
  const rawLevel = settings.graphicsMode === 'auto' ? autoLevel : settings.qualityLevel;
  const effectiveLevel = Math.max(1, Math.min(10, Math.round(rawLevel)));
  const maxDpr = Math.min(Math.max(devicePixelRatio || 1, 1), 2);
  const targetRatio = SCALE_TABLE[effectiveLevel - 1];
  const pixelRatio = Number(Math.min(maxDpr, targetRatio).toFixed(2));
  const farPlane = FAR_CLIP_TABLE[effectiveLevel - 1];
  const shadows = Boolean(settings.shadowsEnabled) && effectiveLevel >= 3;
  const bloom = Boolean(settings.bloomEnabled) && effectiveLevel >= 4;
  return {
    effectiveLevel,
    pixelRatio,
    shadows,
    bloom,
    farPlane,
    maxDrawCalls: 180 + effectiveLevel * 60,
    maxTriangles: 80_000 + effectiveLevel * 45_000
  };
}

export function applySettingsToEngine(
  settings: EngineSettingsValues,
  targets: EngineSettingsTargets,
  devicePixelRatio?: number
): EngineRenderProfile {
  const dpr = devicePixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const profile = computeEngineRenderProfile(settings, dpr);

  if (targets.renderer) {
    targets.renderer.setPixelRatio(profile.pixelRatio);
    if (targets.renderer.shadowMap) {
      targets.renderer.shadowMap.enabled = profile.shadows;
    }
  }

  if (targets.camera) {
    let changed = false;
    if (Math.abs(targets.camera.fov - settings.fov) > 0.01) {
      targets.camera.fov = settings.fov;
      changed = true;
    }
    if (Math.abs(targets.camera.far - profile.farPlane) > 0.5) {
      targets.camera.far = profile.farPlane;
      changed = true;
    }
    if (changed) targets.camera.updateProjectionMatrix();
  }

  if (targets.pipeline) {
    targets.pipeline.setBudget({
      maxDrawCalls: profile.maxDrawCalls,
      maxTriangles: profile.maxTriangles
    });
    targets.pipeline.setConfig({
      bloomEnabled: profile.bloom,
      bloomIntensity: settings.bloomIntensity ?? 0.8
    });
  }

  if (targets.followCamera) {
    targets.followCamera.sensitivity = 0.005 * settings.cameraSensitivity;
    targets.followCamera.invertX = Boolean(settings.invertCameraX);
    targets.followCamera.invertY = Boolean(settings.invertCameraY);
    if (typeof settings.cameraSmoothing === 'number') {
      targets.followCamera.smoothSpeed = settings.cameraSmoothing;
    }
  }

  if (targets.audio) {
    const audio = targets.audio;
    audio.setMuted(Boolean(settings.masterMuted) || settings.masterVolume <= 0);
    audio.setVolume(settings.masterVolume / 100);
    audio.setBusVolume('sfx', settings.sfxVolume / 100);
    audio.setBusMuted('sfx', Boolean(settings.sfxMuted));
    audio.setBusVolume('music', settings.musicVolume / 100);
    audio.setBusMuted('music', Boolean(settings.musicMuted));
    audio.setBusVolume('ambient', (settings.ambientVolume ?? 70) / 100);
    audio.setBusMuted('ambient', Boolean(settings.ambientMuted));
    audio.setBusVolume('ui', (settings.uiVolume ?? 75) / 100);
    audio.setBusMuted('ui', Boolean(settings.uiMuted));
    audio.setSpatialEnabled(settings.spatialAudioEnabled ?? true);
  }

  return profile;
}
