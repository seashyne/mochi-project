// Syncs live game settings into the active RuntimeEngine, FollowCamera, and AudioBus,
// and wires the Esc shortcut to open the center in-game Settings/Graphics modal.

import { MutableRefObject, useEffect, useRef } from 'react';
import { RuntimeEngine } from '../../engine/runtimeEngine';
import { FollowCamera } from '../../engine/camera/followCamera';
import { GameRuntime } from '../../engine/runtime';
import { GameSettingsValues, useGameSettingsStore } from '../../store/useGameSettingsStore';
import { applyGameSettingsToSession, ComputedRenderProfile } from './applyGameSettings';

export interface PlayerSettingsSyncOptions {
  engineRef: MutableRefObject<RuntimeEngine | null>;
  followCameraRef: MutableRefObject<FollowCamera | null>;
  runtimeRef: MutableRefObject<GameRuntime | null>;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  isSidebarOpen: boolean;
  isSettingsOpen: boolean;
  onOpenSettings: () => void;
}

export function usePlayerSettingsSync(options: PlayerSettingsSyncOptions) {
  const store = useGameSettingsStore();
  const invertCameraYRef = useRef<boolean>(store.invertCameraY);
  const profileRef = useRef<ComputedRenderProfile>({
    effectiveLevel: store.qualityLevel,
    pixelRatio: 1,
    shadows: store.shadowsEnabled,
    bloom: store.bloomEnabled,
    bloomIntensity: 0.4,
    farPlane: 915
  });

  const values: GameSettingsValues = {
    graphicsMode: store.graphicsMode,
    qualityLevel: store.qualityLevel,
    shadowsEnabled: store.shadowsEnabled,
    bloomEnabled: store.bloomEnabled,
    bloomIntensity: store.bloomIntensity,
    targetFps: store.targetFps,
    showPerfStats: store.showPerfStats,
    fov: store.fov,
    masterVolume: store.masterVolume,
    masterMuted: store.masterMuted,
    sfxVolume: store.sfxVolume,
    sfxMuted: store.sfxMuted,
    musicVolume: store.musicVolume,
    musicMuted: store.musicMuted,
    ambientVolume: store.ambientVolume,
    ambientMuted: store.ambientMuted,
    uiVolume: store.uiVolume,
    uiMuted: store.uiMuted,
    spatialAudioEnabled: store.spatialAudioEnabled,
    audioOutputDeviceId: store.audioOutputDeviceId,
    micInputDeviceId: store.micInputDeviceId,
    micMuted: store.micMuted,
    cameraSensitivity: store.cameraSensitivity,
    cameraSmoothing: store.cameraSmoothing,
    invertCameraY: store.invertCameraY,
    invertCameraX: store.invertCameraX,
    cameraLockMode: store.cameraLockMode,
    showTouchPad: store.showTouchPad,
    hudScale: store.hudScale,
    showControlHints: store.showControlHints,
    showDevConsole: store.showDevConsole,
    reduceMotion: store.reduceMotion
  };

  invertCameraYRef.current = values.invertCameraY;

  useEffect(() => {
    profileRef.current = applyGameSettingsToSession(values, {
      engine: options.engineRef.current,
      followCamera: options.followCameraRef.current,
      runtime: options.runtimeRef.current,
      canvas: options.canvasRef.current
    });
  }, [
    values.graphicsMode,
    values.qualityLevel,
    values.shadowsEnabled,
    values.bloomEnabled,
    values.bloomIntensity,
    values.targetFps,
    values.fov,
    values.masterVolume,
    values.masterMuted,
    values.sfxVolume,
    values.sfxMuted,
    values.musicVolume,
    values.musicMuted,
    values.ambientVolume,
    values.ambientMuted,
    values.uiVolume,
    values.uiMuted,
    values.spatialAudioEnabled,
    values.audioOutputDeviceId,
    values.cameraSensitivity,
    values.cameraSmoothing,
    values.invertCameraY,
    values.invertCameraX,
    options.engineRef,
    options.followCameraRef,
    options.runtimeRef,
    options.canvasRef
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (options.isSidebarOpen || options.isSettingsOpen) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      event.preventDefault();
      options.onOpenSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [options.isSidebarOpen, options.isSettingsOpen, options.onOpenSettings]);

  return {
    settings: values,
    updateSettings: store.updateSettings,
    setQualityLevel: store.setQualityLevel,
    resetDefaults: store.resetDefaults,
    invertCameraYRef,
    profileRef
  };
}
