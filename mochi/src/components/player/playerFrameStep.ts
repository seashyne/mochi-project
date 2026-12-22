// Player movement, camera controls and visual frame updates.

import * as THREE from 'three';
import type { NormalizedInputState } from '../../engine/inputController';
import type { RuntimeEngine } from '../../engine/runtimeEngine';
import type { CharacterPhysicsController, RigidBody } from '../../engine/physics';
import type { FollowCamera } from '../../engine/camera/followCamera';
import type { MultiplayerManager } from '../../engine/multiplayerManager';
import {
  applyExperienceSettingsToRuntime,
  FallRespawnTracker,
  type ExperienceSettings,
  type GameRuntime,
  type RuntimeExperienceCapabilities
} from '../../engine/runtime';
import type { HumanoidAvatarInstance } from '../../engine/avatar/avatarBuilder';
import { stepEmoteAnimation } from '../../engine/avatar/avatarEmotes';
import type { MochiAnimationClip } from '../../engine/animation/clip';
import type { VoiceChatClient } from '../../engine/runtime/voiceChatClient';
import type { CameraLockMode } from '../../store/useGameSettingsStore';

export interface ActiveEmoteRuntime {
  id: string;
  elapsed: number;
  durationSec: number;
  clips?: MochiAnimationClip[];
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
  pausedVelocity: THREE.Vector3Like | null;
  cameraLockMode?: CameraLockMode;
  voiceClient?: VoiceChatClient | null;
  experienceCapabilities?: RuntimeExperienceCapabilities;
  fallRespawn?: FallRespawnTracker;
  onFallRespawn?: () => void;
  onFallCountdown?: (sec: number) => void;
  emote?: { current: ActiveEmoteRuntime | null };
  /** Interpolated display position (prevPos -> currPos by alpha) to eliminate 60Hz/120Hz visual jitter. */
  renderPos?: { x: number; y: number; z: number };
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, Math.max(0, factor));
}

export function applyPlayerCameraInput(ctx: Pick<PlayerFrameContext,
  'state' | 'dt' | 'followCamera' | 'cameraLockMode' | 'experienceCapabilities'
>): CameraLockMode {
  const { state, dt, followCamera, cameraLockMode, experienceCapabilities: caps } = ctx;
  const disallowShiftLock = caps !== undefined && !caps.allowShiftLock;
  const rawMode: CameraLockMode =
    disallowShiftLock && cameraLockMode === 'shift_lock' ? 'free' : (cameraLockMode ?? 'free');
  const effectiveLockMode: CameraLockMode =
    caps?.cameraMode === 'lock_first_person'
      ? 'free'
      : caps?.cameraMode === 'orbital' && rawMode === 'free'
        ? 'follow'
        : rawMode;

  followCamera.shoulderOffset = effectiveLockMode === 'shift_lock' ? 1.25 : 0;

  // A drag may have ended since its last motion event. Consume the sampled delta once.
  if (state.pointer.dx !== 0 || state.pointer.dy !== 0) {
    followCamera.orbit(state.pointer.dx, state.pointer.dy);
  } else if (effectiveLockMode === 'follow' && Math.abs(state.axes.x) > 0.25) {
    followCamera.theta -= state.axes.x * dt * 1.15;
  }
  if (state.pointer.wheelDelta !== 0) {
    followCamera.zoom(state.pointer.wheelDelta);
  }
  return effectiveLockMode;
}

export function stepPlayerControls(ctx: Pick<PlayerFrameContext,
  'state' | 'dt' | 'worldReady' | 'worldUpdate' | 'playerBody' | 'controller' |
  'followCamera' | 'avatar' | 'runtime' | 'pausedVelocity' | 'fallRespawn' | 'onFallRespawn' | 'onFallCountdown'
>, jump = ctx.state.actions.jump): { seated: boolean; pausedVelocity: PlayerFrameContext['pausedVelocity'] } {
  const {
    state, dt, worldReady, worldUpdate, playerBody, controller, followCamera, avatar,
    runtime, fallRespawn, onFallRespawn, onFallCountdown
  } = ctx;
  let pausedVelocity = ctx.pausedVelocity;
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

  const posBefore = controller.getPosition();
  const isRespawning = Boolean(
    terrainReady && fallRespawn && onFallRespawn && fallRespawn.step(dt, posBefore.y, onFallRespawn, onFallCountdown)
  );
  if (isRespawning) playerBody.setVelocity(0, 0, 0);

  const seated = Boolean(
    terrainReady && !isRespawning &&
      runtime?.seats.stepSeatedFrame(dt, state.axes, jump, controller, avatar)
  );
  if (terrainReady && !isRespawning && !seated) {
    controller.update(state.axes, jump, state.actions.sprint, dt, followCamera.getYaw());
  }

  return { seated, pausedVelocity };
}

export function renderPlayerFrame(ctx: Pick<PlayerFrameContext,
  'dt' | 'playerBody' | 'controller' | 'followCamera' | 'avatar' | 'localPos' |
  'multiplayer' | 'runtime' | 'voiceClient' | 'experienceCapabilities' | 'emote' | 'renderPos'
>, effectiveLockMode: CameraLockMode, seated: boolean): void {
  const { dt, playerBody, controller, followCamera, avatar, localPos, multiplayer,
    runtime, voiceClient, experienceCapabilities: caps } = ctx;
  const pos = controller.getPosition();
  const displayPos = ctx.renderPos ?? pos;
  localPos.set(pos.x, pos.y, pos.z);
  const targetYaw = !seated && effectiveLockMode === 'shift_lock' ? followCamera.getYaw() : controller.getFacingAngle();
  const smoothYaw = effectiveLockMode === 'shift_lock'
    ? targetYaw
    : lerpAngle(avatar.root.rotation.y, targetYaw, 1 - Math.exp(-16 * Math.min(dt, 0.05)));
  if (!seated) {
    avatar.root.position.set(displayPos.x, displayPos.y - 0.6, displayPos.z);
    avatar.root.rotation.y = smoothYaw;
    const speed = Math.hypot(playerBody.velocity.x, playerBody.velocity.z);
    const emote = ctx.emote?.current ?? null;
    if (emote && emote.elapsed < emote.durationSec) {
      emote.elapsed += dt;
      stepEmoteAnimation(avatar, emote.id, emote.elapsed, emote.clips);
    } else {
      if (emote && ctx.emote) ctx.emote.current = null;
      if (!controller.getGrounded() && Math.abs(playerBody.velocity.y) > 0.6) avatar.setJumpPose(true);
      else avatar.stepWalkCycle(speed, dt);
    }
  }

  followCamera.setTarget(displayPos);
  multiplayer.updateLocalPlayer(localPos, smoothYaw);
  runtime?.audio.setListener(pos, followCamera.getYaw());
  runtime?.update(dt);
  if (caps?.voiceChatEnabled !== false) {
    voiceClient?.updateSpatial(pos, followCamera.getYaw(), multiplayer.getPeerPositions());
  }
}

export function applyWorldExperienceSettings(params: {
  exp: ExperienceSettings;
  engine: RuntimeEngine;
  controller: CharacterPhysicsController;
  followCamera: FollowCamera;
  avatarRoot: THREE.Object3D;
  runtime: GameRuntime | null;
  fallRespawn: FallRespawnTracker;
}): RuntimeExperienceCapabilities {
  params.fallRespawn.configure(params.exp);
  return applyExperienceSettingsToRuntime({
    settings: params.exp,
    physics: params.engine.getPhysicsWorld(),
    controller: params.controller,
    followCamera: params.followCamera,
    avatarRoot: params.avatarRoot,
    runtime: params.runtime ?? undefined
  });
}
