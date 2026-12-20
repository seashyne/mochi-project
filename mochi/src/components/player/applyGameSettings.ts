// Applies persisted graphics, camera, and audio settings directly to a live 3D RuntimeEngine session.

import { RuntimeEngine } from '../../engine/runtimeEngine';
import { FollowCamera } from '../../engine/camera/followCamera';
import { GameRuntime } from '../../engine/runtime';
import {
  GameSettingsValues,
  resolveEffectiveQuality
} from '../../store/useGameSettingsStore';
import { computeCoreRenderProfile } from '../../engine/runtime/renderProfile';

export interface ComputedRenderProfile {
  effectiveLevel: number;
  pixelRatio: number;
  shadows: boolean;
  bloom: boolean;
  bloomIntensity: number;
  farPlane: number;
}

export function computeRenderProfile(
  settings: GameSettingsValues,
  devicePixelRatio = 1
): ComputedRenderProfile {
  const core = computeCoreRenderProfile(resolveEffectiveQuality(settings), settings, devicePixelRatio);
  return {
    effectiveLevel: core.effectiveLevel,
    pixelRatio: core.pixelRatio,
    shadows: core.shadows,
    bloom: core.bloom,
    bloomIntensity: core.bloomIntensity,
    farPlane: core.farPlane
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

  // Do not rewrite authored light.castShadow flags. Playtest uses the same
  // global shadowMap switch, so a creator's per-light choices survive both
  // surfaces and the user's shadow preference only gates the shadow pass.

  const camera = targets.engine?.getCamera();
  if (camera) {
    camera.fov = settings.fov;
    camera.far = profile.farPlane;
    camera.updateProjectionMatrix();
  }

  const pipeline = targets.engine?.getPostProcessingPipeline();
  if (pipeline) {
    const intensityScale = (settings.bloomIntensity ?? 0.35) / 0.35;
    pipeline.setUserBloomOverride(profile.bloom, intensityScale);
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
