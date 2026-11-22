// Small viewport helpers: input status text and fullscreen toggling.
// Kept out of PlayerViewport so the component stays within the SRP line ceiling.

import * as THREE from 'three';
import { NormalizedInputState } from '../../engine/inputController';
import { RuntimeEngine } from '../../engine/runtimeEngine';
import { CharacterPhysicsController, RigidBody } from '../../engine/physics';
import { FollowCamera } from '../../engine/camera/followCamera';
import { MultiplayerManager } from '../../engine/multiplayerManager';
import { HumanoidAvatarInstance } from '../../engine/avatar/avatarBuilder';
import { GameRuntime, RuntimePlayerHandle } from '../../engine/runtime';
import { respawnCharacterAtWorldSpawn } from '../../engine/runtime/respawnPlayer';
import type { VoiceChatClient } from '../../engine/runtime/voiceChatClient';
import type { CameraLockMode } from '../../store/useGameSettingsStore';
import { PlayerPerfSnapshot } from './PlayerPerfStatsBar';
import { ComputedRenderProfile } from './applyGameSettings';

export interface InputLabels {
  move: string;
  actionJump: string;
  actionSprint: string;
  actionOrbit: string;
  grounded: string;
  readyInput: string;
}

export function summarizeInput(state: NormalizedInputState, grounded: boolean, labels: InputLabels): string {
  const parts: string[] = [];
  if (state.axes.x !== 0 || state.axes.y !== 0) {
    parts.push(`${labels.move}(${state.axes.x.toFixed(1)}, ${state.axes.y.toFixed(1)})`);
  }
  if (state.actions.jump) parts.push(labels.actionJump);
  if (state.actions.sprint) parts.push(labels.actionSprint);
  if (state.pointer.isDown) parts.push(labels.actionOrbit);
  if (grounded) parts.push(labels.grounded);
  return parts.length > 0 ? parts.join(' + ') : labels.readyInput;
}

export function handleTogglePause(
  engine: RuntimeEngine | null,
  isPaused: boolean,
  setIsPaused: (paused: boolean) => void
) {
  if (!engine) return;
  if (isPaused) {
    engine.resume();
    setIsPaused(false);
  } else {
    engine.pause();
    setIsPaused(true);
  }
}

export function handleRestart(
  engine: RuntimeEngine | null,
  setIsPaused: (paused: boolean) => void
) {
  engine?.restart();
  setIsPaused(false);
}

export function handleRespawnPlayer(params: {
  engine: RuntimeEngine | null;
  runtime: GameRuntime | null;
  player?: RuntimePlayerHandle | null;
  multiplayer?: { notifyRespawn: (pos: { x: number; y: number; z: number }, rotationY?: number) => void } | null;
  controller: CharacterPhysicsController;
  followCamera: FollowCamera;
  avatarRoot: THREE.Object3D;
  localPos: THREE.Vector3;
  fallbackSpawn: { x: number; y: number; z: number } | null;
  notifyMessage?: string;
  setIsPaused: (paused: boolean) => void;
}) {
  const { engine, runtime, player, multiplayer, controller, followCamera, avatarRoot, localPos, fallbackSpawn, notifyMessage, setIsPaused } = params;
  if (runtime && player) {
    respawnCharacterAtWorldSpawn({
      world: runtime.world,
      controller,
      followCamera,
      player,
      audio: runtime.audio,
      state: runtime.state,
      multiplayer,
      fallbackSpawn,
      notifyMessage,
      onSyncVisual: (pos) => {
        avatarRoot.position.set(pos.x, pos.y, pos.z);
        avatarRoot.rotation.y = 0;
        localPos.set(pos.x, pos.y, pos.z);
      }
    });
  } else if (fallbackSpawn) {
    controller.setSpawnPoint(fallbackSpawn);
    controller.respawn();
    controller.setFacingAngle(0);
    const landed = controller.getPosition();
    followCamera.theta = 0;
    followCamera.phi = Math.PI / 4;
    followCamera.setTarget(landed);
    followCamera.teleportToTarget();
    avatarRoot.position.set(landed.x, landed.y, landed.z);
    avatarRoot.rotation.y = 0;
    localPos.set(landed.x, landed.y, landed.z);
    multiplayer?.notifyRespawn(landed, 0);
  }
  engine?.resume();
  setIsPaused(false);
}

export async function toggleFullscreen(element: HTMLElement | null): Promise<void> {
  if (!element) return;
  try {
    if (!document.fullscreenElement) {
      await element.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Browsers may reject fullscreen without a user gesture; nothing to recover.
  }
}

export function observeViewportResize(
  container: HTMLElement | null,
  canvas: HTMLCanvasElement,
  engine: RuntimeEngine
): () => void {
  const syncSize = () => {
    const width = container?.clientWidth || canvas.clientWidth || 800;
    const height = container?.clientHeight || canvas.clientHeight || 500;
    if (width > 0 && height > 0) engine.resize(width, height);
  };

  syncSize();
  window.addEventListener('resize', syncSize);

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && container) {
    observer = new ResizeObserver(syncSize);
    observer.observe(container);
  }

  return () => {
    window.removeEventListener('resize', syncSize);
    observer?.disconnect();
  };
}

export interface PlayerFrameContext {
  state: NormalizedInputState;
  dt: number;
  worldReady: boolean;
  worldUpdate: (position: { x: number; y: number; z: number }) => boolean;
  playerBody: RigidBody;
  controller: CharacterPhysicsController;
  followCamera: FollowCamera;
  avatar: HumanoidAvatarInstance;
  localPos: THREE.Vector3;
  multiplayer: MultiplayerManager;
  runtime: GameRuntime | null;
  pausedVelocity: { x: number; y: number; z: number } | null;
  invertCameraY?: boolean;
  cameraLockMode?: CameraLockMode;
  voiceClient?: VoiceChatClient | null;
}

export function stepPlayerFrame(ctx: PlayerFrameContext): { x: number; y: number; z: number } | null {
  const { state, dt, worldReady, worldUpdate, playerBody, controller, followCamera, avatar, localPos, multiplayer, runtime, cameraLockMode, voiceClient } = ctx;
  let pausedVelocity = ctx.pausedVelocity;

  followCamera.shoulderOffset = cameraLockMode === 'shift_lock' ? 1.25 : 0;

  if (state.pointer.isDown && (state.pointer.dx !== 0 || state.pointer.dy !== 0)) {
    followCamera.orbit(state.pointer.dx, state.pointer.dy);
  } else if (cameraLockMode === 'follow' && Math.abs(state.axes.x) > 0.25) {
    followCamera.theta -= state.axes.x * dt * 1.15;
  }
  const terrainReady = worldReady && worldUpdate(controller.getPosition());
  if (!terrainReady && playerBody.type === 'dynamic') {
    pausedVelocity = { ...playerBody.velocity };
    playerBody.type = 'kinematic';
    playerBody.setVelocity(0, 0, 0);
  } else if (terrainReady && playerBody.type === 'kinematic') {
    playerBody.type = 'dynamic';
    if (pausedVelocity) playerBody.setVelocity(pausedVelocity.x, pausedVelocity.y, pausedVelocity.z);
    pausedVelocity = null;
  }

  const seated = Boolean(
    terrainReady &&
      runtime?.seats.stepSeatedFrame(dt, state.axes, state.actions.jump, controller, avatar)
  );
  if (terrainReady && !seated) {
    controller.update(state.axes, state.actions.jump, state.actions.sprint, dt, followCamera.getYaw());
  }

  const pos = controller.getPosition();
  localPos.set(pos.x, pos.y, pos.z);
  const yaw = !seated && cameraLockMode === 'shift_lock' ? followCamera.getYaw() : controller.getFacingAngle();
  if (!seated) {
    avatar.root.position.set(pos.x, pos.y, pos.z);
    avatar.root.rotation.y = yaw;
    const moveMag = Math.hypot(state.axes.x, state.axes.y);
    if (!controller.getGrounded()) avatar.setJumpPose(true);
    else avatar.stepWalkCycle(moveMag * (state.actions.sprint ? 9.6 : 6.0), dt);
  }

  followCamera.setTarget(pos);
  multiplayer.updateLocalPlayer(localPos, yaw);
  runtime?.update(dt);
  voiceClient?.updateSpatial(pos, followCamera.getYaw(), multiplayer.getPeerPositions());
  return pausedVelocity;
}

export function createPlayerRigidBody(playerId: string): RigidBody {
  return new RigidBody({
    id: playerId,
    type: 'dynamic',
    position: { x: 0, y: 1.0, z: 0 },
    shape: { type: 'sphere', radius: 0.6 },
    material: { friction: 0.4, restitution: 0.0 }
  });
}

export const INITIAL_PERF_SNAPSHOT: PlayerPerfSnapshot = {
  fps: 60,
  frameTimeMs: 16.7,
  drawCalls: 0,
  triangles: 0,
  qualityLevel: 7,
  pixelRatio: 1
};

export function buildPerfSnapshot(
  engine: RuntimeEngine,
  fps: number,
  frameTimeMs: number,
  profile: ComputedRenderProfile
): PlayerPerfSnapshot {
  const diag = engine.renderDiagnostics.getStats();
  return {
    fps,
    frameTimeMs,
    drawCalls: diag?.drawCalls ?? 0,
    triangles: diag?.triangles ?? 0,
    qualityLevel: profile.effectiveLevel,
    pixelRatio: profile.pixelRatio
  };
}


