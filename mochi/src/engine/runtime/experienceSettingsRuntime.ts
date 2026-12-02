// Shared ExperienceSettings parsing, capability resolution, live runtime
// application, and fall-respawn tracking for Playtest and Published Player.

import type * as THREE from 'three';
import {
  DEFAULT_EXPERIENCE_SETTINGS,
  normalizeExperienceSettings,
  parseExperienceSettings,
  type ExperienceCameraMode,
  type ExperienceSettings,
  type ExperienceTextChatMode
} from '../studio/experienceSettings';
import type { FollowCamera } from '../camera/followCamera';
import type { CharacterPhysicsController, PhysicsWorld } from '../physics';

export {
  DEFAULT_EXPERIENCE_SETTINGS,
  normalizeExperienceSettings,
  parseExperienceSettings,
  type ExperienceCameraMode,
  type ExperienceSettings,
  type ExperienceTextChatMode
};

export interface RuntimeExperienceCapabilities {
  gravity: number;
  walkSpeed: number;
  sprintMultiplier: number;
  jumpPower: number;
  maxSlopeAngle: number;
  fallRespawnY: number;
  respawnTimeSec: number;
  avatarScale: number;
  allowPlayerCollisions: boolean;
  allowShiftLock: boolean;
  cameraMode: ExperienceCameraMode;
  cameraMinZoom: number;
  cameraMaxZoom: number;
  textChatMode: ExperienceTextChatMode;
  classicChatEnabled: boolean;
  bubbleChatEnabled: boolean;
  voiceChatEnabled: boolean;
}

export function parseExperienceSettingsFromManifest(
  rawManifest?: string,
  parsed?: { experienceSettings?: Partial<ExperienceSettings> | null } | null
): ExperienceSettings {
  if (parsed?.experienceSettings) {
    return normalizeExperienceSettings(parsed.experienceSettings);
  }
  if (!rawManifest) return normalizeExperienceSettings(null);
  try {
    const obj = JSON.parse(rawManifest) as { experienceSettings?: Record<string, unknown> };
    return normalizeExperienceSettings(obj?.experienceSettings ?? null);
  } catch {
    return normalizeExperienceSettings(null);
  }
}

export function resolveExperienceCapabilities(
  settings?: Partial<ExperienceSettings> | null
): RuntimeExperienceCapabilities {
  const s = normalizeExperienceSettings(settings);
  return {
    gravity: s.gravity,
    walkSpeed: s.walkSpeed,
    sprintMultiplier: s.sprintMultiplier,
    jumpPower: s.jumpPower,
    maxSlopeAngle: s.maxSlopeAngle,
    fallRespawnY: s.fallRespawnY,
    respawnTimeSec: s.respawnTimeSec,
    avatarScale: s.avatarScale,
    allowPlayerCollisions: s.allowPlayerCollisions,
    allowShiftLock: Boolean(s.allowShiftLock && s.cameraMode !== 'lock_first_person'),
    cameraMode: s.cameraMode,
    cameraMinZoom: s.cameraMinZoom,
    cameraMaxZoom: s.cameraMaxZoom,
    textChatMode: s.textChatMode,
    classicChatEnabled: s.textChatMode === 'both' || s.textChatMode === 'classic',
    bubbleChatEnabled: s.textChatMode === 'both' || s.textChatMode === 'bubble',
    voiceChatEnabled: s.voiceChatEnabled
  };
}

export function applyExperienceSettingsToRuntime(params: {
  settings?: Partial<ExperienceSettings> | null;
  physics: PhysicsWorld;
  controller: CharacterPhysicsController;
  followCamera: FollowCamera;
  avatarRoot?: THREE.Object3D;
  runtime?: { setExperienceCapabilities?: (s?: Partial<ExperienceSettings> | null) => void };
}): RuntimeExperienceCapabilities {
  const s = normalizeExperienceSettings(params.settings);
  const caps = resolveExperienceCapabilities(s);

  params.physics.gravity.y = -Math.abs(caps.gravity);
  params.physics.allowPlayerCollisions = caps.allowPlayerCollisions;
  params.controller.applyConfig({
    walkSpeed: caps.walkSpeed,
    sprintMultiplier: caps.sprintMultiplier,
    jumpVelocity: caps.jumpPower,
    minGroundNormalY: Math.cos((caps.maxSlopeAngle * Math.PI) / 180)
  });

  if (params.avatarRoot) {
    params.avatarRoot.scale.setScalar(0.75 * caps.avatarScale);
  }

  if (caps.cameraMode === 'lock_first_person') {
    params.followCamera.minRadius = 0.5;
    params.followCamera.maxRadius = 0.8;
    params.followCamera.radius = 0.6;
    params.followCamera.shoulderOffset = 0;
  } else {
    params.followCamera.minRadius = caps.cameraMinZoom;
    params.followCamera.maxRadius = caps.cameraMaxZoom;
    params.followCamera.radius = Math.max(
      caps.cameraMinZoom,
      Math.min(caps.cameraMaxZoom, params.followCamera.radius)
    );
    if (!caps.allowShiftLock) {
      params.followCamera.shoulderOffset = 0;
    }
  }

  params.runtime?.setExperienceCapabilities?.(s);
  return caps;
}

export class FallRespawnTracker {
  private fallRespawnY: number;
  private respawnTimeSec: number;
  private pendingSec: number | null = null;

  constructor(settings?: Partial<ExperienceSettings> | null) {
    const s = normalizeExperienceSettings(settings);
    this.fallRespawnY = s.fallRespawnY;
    this.respawnTimeSec = s.respawnTimeSec;
  }

  configure(settings?: Partial<ExperienceSettings> | null): void {
    const s = normalizeExperienceSettings(settings);
    this.fallRespawnY = s.fallRespawnY;
    this.respawnTimeSec = s.respawnTimeSec;
  }

  reset(): void {
    this.pendingSec = null;
  }

  isRespawning(): boolean {
    return this.pendingSec !== null;
  }

  step(
    dt: number,
    posY: number,
    onRespawn: () => void,
    onCountdownStart?: (sec: number) => void
  ): boolean {
    if (this.pendingSec === null) {
      if (posY >= this.fallRespawnY) return false;
      if (this.respawnTimeSec <= 0) {
        this.reset();
        onRespawn();
        return true;
      }
      this.pendingSec = this.respawnTimeSec;
      onCountdownStart?.(this.pendingSec);
      return true;
    }

    this.pendingSec -= Math.max(0, dt);
    if (this.pendingSec <= 0) {
      this.reset();
      onRespawn();
    }
    return true;
  }
}
