// Applies persisted graphics, camera, and audio settings directly to a live 3D RuntimeEngine session.

import * as THREE from 'three';
import { RuntimeEngine } from '../../engine/runtimeEngine';
import { FollowCamera } from '../../engine/camera/followCamera';
import { GameRuntime } from '../../engine/runtime';
import {
  GameSettingsValues,
  resolveEffectiveQuality
} from '../../store/useGameSettingsStore';

export interface ComputedRenderProfile {
  effectiveLevel: number;
  pixelRatio: number;
  shadows: boolean;
  bloom: boolean;
  bloomIntensity: number;
  farPlane: number;
}

const QUALITY_SCALE_TABLE = [0.6, 0.7, 0.8, 0.9, 1.0, 1.15, 1.35, 1.55, 1.8, 2.0];

export function computeRenderProfile(
  settings: GameSettingsValues,
  devicePixelRatio = 1
): ComputedRenderProfile {
  const effectiveLevel = resolveEffectiveQuality(settings);
  const clampedDpr = Math.max(1, Math.min(2, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1));
  const targetRatio = QUALITY_SCALE_TABLE[effectiveLevel - 1] ?? 1.0;
  const pixelRatio = Number((effectiveLevel <= 5 ? targetRatio : Math.min(clampedDpr, targetRatio)).toFixed(2));
  const shadows = settings.shadowsEnabled && effectiveLevel >= 4;
  const bloom = settings.bloomEnabled && effectiveLevel >= 5;
  const bloomIntensity = bloom ? Number((0.2 + (effectiveLevel - 4) * 0.06).toFixed(2)) : 0;
  const farPlane = 250 + effectiveLevel * 95;

  return {
    effectiveLevel,
    pixelRatio,
    shadows,
    bloom,
    bloomIntensity,
    farPlane
  };
}

export interface LiveSessionTargets {
  engine: RuntimeEngine | null;
  followCamera: FollowCamera | null;
  runtime: GameRuntime | null;
  canvas: HTMLCanvasElement | null;
}

export function applyGameSettingsToSession(
  settings: GameSettingsValues,
  targets: LiveSessionTargets
): ComputedRenderProfile {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const profile = computeRenderProfile(settings, dpr);

  const renderer = targets.engine?.getRenderer();
  if (renderer) {
    renderer.setPixelRatio(profile.pixelRatio);
    renderer.shadowMap.enabled = profile.shadows;
    if (targets.canvas) {
      const width = targets.canvas.clientWidth || 800;
      const height = targets.canvas.clientHeight || 500;
      if (width > 0 && height > 0) targets.engine?.resize(width, height);
    }
  }

  const scene = targets.engine?.getScene();
  if (scene) {
    scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight) {
        obj.castShadow = profile.shadows;
      }
    });
  }

  const camera = targets.engine?.getCamera();
  if (camera) {
    camera.fov = settings.fov;
    camera.far = profile.farPlane;
    camera.updateProjectionMatrix();
  }

  const pipeline = targets.engine?.getPostProcessingPipeline();
  if (pipeline) {
    const intensityScale = (settings.bloomIntensity ?? 0.8) / 0.8;
    pipeline.setConfig({
      bloomEnabled: profile.bloom,
      bloomIntensity: profile.bloom ? Number((profile.bloomIntensity * intensityScale).toFixed(2)) : 0
    });
  }

  targets.engine?.setMaxFps(settings.targetFps ?? 0);

  if (targets.followCamera) {
    targets.followCamera.sensitivity = 0.005 * settings.cameraSensitivity;
    targets.followCamera.smoothSpeed = settings.cameraSmoothing;
    targets.followCamera.invertX = settings.invertCameraX;
    targets.followCamera.invertY = settings.invertCameraY;
  }

  if (targets.runtime) {
    const audio = targets.runtime.audio;
    audio.setMuted(settings.masterMuted || settings.masterVolume <= 0);
    audio.setVolume(settings.masterVolume / 100);
    audio.setBusVolume('sfx', settings.sfxVolume / 100);
    audio.setBusMuted('sfx', settings.sfxMuted);
    audio.setBusVolume('music', settings.musicVolume / 100);
    audio.setBusMuted('music', settings.musicMuted);
    audio.setBusVolume('ambient', settings.ambientVolume / 100);
    audio.setBusMuted('ambient', settings.ambientMuted);
    audio.setBusVolume('ui', settings.uiVolume / 100);
    audio.setBusMuted('ui', settings.uiMuted);
    audio.setSpatialEnabled(settings.spatialAudioEnabled);
    if (settings.audioOutputDeviceId) {
      void audio.setOutputDevice(settings.audioOutputDeviceId);
    }
  }

  return profile;
}
