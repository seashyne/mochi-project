// React hook wiring M28 Backpack hotbar keys (1-9, Backspace, click), Seat (E),
// Shift-Lock camera toggle, and WebRTC 3D Spatial Voice Chat in PlayerViewport.

import { useEffect, useRef } from 'react';
import type { RealtimeRoomClient } from '../../api/rooms';
import type { PlayerPresence } from '../../api/types';
import type { GameRuntime } from '../../engine/runtime';
import type { CharacterPhysicsController } from '../../engine/physics';
import type { FollowCamera } from '../../engine/camera/followCamera';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { VoiceChatClient } from '../../engine/runtime/voiceChatClient';

export interface PlayerM28ControlsOptions {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  runtimeRef: React.MutableRefObject<GameRuntime | null>;
  controllerRef: React.MutableRefObject<CharacterPhysicsController | null>;
  followCameraRef: React.MutableRefObject<FollowCamera | null>;
  activeRoomClient: RealtimeRoomClient | null;
  selfId: string | null;
  peers: PlayerPresence[];
  mutedPeerIds: Set<string>;
  settings: GameSettingsValues;
  isModalOpen: boolean;
  allowShiftLock?: boolean;
  voiceChatEnabled?: boolean;
  onUpdateSettings: (patch: Partial<GameSettingsValues>) => void;
  onToggleEmoteWheel?: () => void;
}

export function usePlayerM28Controls(opts: PlayerM28ControlsOptions) {
  const {
    canvasRef,
    runtimeRef,
    controllerRef,
    followCameraRef,
    activeRoomClient,
    selfId,
    peers,
    mutedPeerIds,
    settings,
    isModalOpen,
    allowShiftLock = true,
    voiceChatEnabled = true,
    onUpdateSettings
  } = opts;

  const voiceRef = useRef<VoiceChatClient | null>(null);
  if (!voiceRef.current) voiceRef.current = new VoiceChatClient();

  useEffect(() => {
    const voice = voiceRef.current;
    if (!voice) return;
    if (voiceChatEnabled && activeRoomClient && selfId) {
      voice.attach(activeRoomClient, selfId);
    } else {
      voice.detach();
    }
  }, [voiceChatEnabled, activeRoomClient, selfId]);

  useEffect(() => {
    voiceRef.current?.updatePeerList(peers.map((p) => p.id));
  }, [peers]);

  useEffect(() => {
    voiceRef.current?.setMutedPeers(mutedPeerIds);
  }, [mutedPeerIds]);

  useEffect(() => {
    voiceRef.current?.setSpatialEnabled(settings.spatialAudioEnabled);
  }, [settings.spatialAudioEnabled]);

  useEffect(() => {
    void voiceRef.current?.setOutputDevice(settings.audioOutputDeviceId);
  }, [settings.audioOutputDeviceId]);

  useEffect(() => {
    if (!voiceChatEnabled || !activeRoomClient || !selfId) return;
    void voiceRef.current?.setMicState(settings.micMuted, settings.micInputDeviceId);
  }, [voiceChatEnabled, activeRoomClient, selfId, settings.micMuted, settings.micInputDeviceId]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if ((isModalOpen || !allowShiftLock) && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch { /* ignore */ }
    }
    if (!allowShiftLock && settings.cameraLockMode === 'shift_lock') {
      onUpdateSettings({ cameraLockMode: 'free' });
    }
  }, [isModalOpen, allowShiftLock, settings.cameraLockMode, onUpdateSettings]);

  useEffect(() => () => {
    voiceRef.current?.dispose();
    voiceRef.current = null;
  }, []);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      const tag = (el as HTMLElement | null)?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isModalOpen || isTypingTarget(event.target)) return;
      const runtime = runtimeRef.current;
      const controller = controllerRef.current;
      if (!runtime) return;

      if (event.code.startsWith('Digit') && event.code !== 'Digit0') {
        const slot = Number(event.code.slice(5)) - 1;
        if (slot >= 0 && slot < 9) {
          runtime.backpack.equipSlot(slot);
          return;
        }
      }

      if (event.code === 'Backspace' && runtime.backpack.getEquippedTool()) {
        event.preventDefault();
        const pos = controller?.getPosition() ?? { x: 0, y: 1, z: 0 };
        const yaw = controller?.getFacingAngle() ?? 0;
        runtime.backpack.dropEquipped(pos, yaw);
        return;
      }

      if (event.code === 'KeyE' && controller && !runtime.seats.getOccupiedSeatId()) {
        runtime.seats.tryEnterNearbySeat(controller.getPosition(), controller);
        return;
      }

      if (event.code === 'KeyB' && !event.repeat && opts.onToggleEmoteWheel) {
        event.preventDefault();
        opts.onToggleEmoteWheel();
        return;
      }

      if ((event.code === 'AltLeft' || event.code === 'ControlLeft') && !event.repeat) {
        if (!allowShiftLock) return;
        event.preventDefault();
        const nextMode = settings.cameraLockMode === 'shift_lock' ? 'free' : 'shift_lock';
        onUpdateSettings({ cameraLockMode: nextMode });
        const canvasEl = canvasRef.current;
        if (nextMode === 'shift_lock' && canvasEl && typeof canvasEl.requestPointerLock === 'function') {
          try { canvasEl.requestPointerLock(); } catch { /* ignore */ }
        } else if (nextMode !== 'shift_lock' && typeof document !== 'undefined' && document.pointerLockElement) {
          try { document.exitPointerLock(); } catch { /* ignore */ }
        }
      }
    };

    const onPointerLockChange = () => {
      if (typeof document === 'undefined') return;
      if (!document.pointerLockElement && settings.cameraLockMode === 'shift_lock') {
        onUpdateSettings({ cameraLockMode: 'free' });
      }
    };

    const canvas = canvasRef.current;
    const onPointerDown = (ev: MouseEvent) => {
      if (ev.button !== 0 || isModalOpen) return;
      runtimeRef.current?.backpack.activateEquipped();
    };
    const onPointerUp = (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      runtimeRef.current?.backpack.deactivateEquipped();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas?.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mouseup', onPointerUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas?.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('mouseup', onPointerUp);
    };
  }, [
    canvasRef,
    runtimeRef,
    controllerRef,
    followCameraRef,
    isModalOpen,
    allowShiftLock,
    settings.cameraLockMode,
    onUpdateSettings
  ]);

  return { voiceRef };
}
