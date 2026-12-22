// Remote player avatar geometry, grounded foot alignment, locomotion animation,
// emote playback, and floating 3D nametag. Kept out of MultiplayerManager so that
// file stays focused on networking and interpolation.

import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance } from './avatar/avatarBuilder';
import { applyAppearance, type AppliedLayers } from './avatar/assetRenderer';
import { resolveAppearance } from './avatar/appearanceResolver';
import { STARTER_EMOTES, stepEmoteAnimation } from './avatar/avatarEmotes';
import { blendAvatarPose, captureAvatarPose } from './avatar/avatarPoseBlend';
import { createPeerNametag, type PeerNametagHandle } from './peerNametag';

export const PEER_AVATAR_GROUND_OFFSET = -0.6;

interface PeerMotionState {
  smoothSpeed: number;
  initialized: boolean;
  lastX: number;
  lastY: number;
  lastZ: number;
}

export function triggerPeerEmote(group: THREE.Group, emoteId: string): void {
  const starter = STARTER_EMOTES.find((e) => e.id === emoteId);
  group.userData.activeEmote = { id: emoteId, elapsed: 0, durationSec: starter?.durationSec ?? 2.2 };
}

export function updatePeerAvatarName(group: THREE.Group, username: string): void {
  const clean = username.trim();
  if (!clean) return;
  group.name = `avatar_${clean}`;
  const nametag = group.userData.nametag as PeerNametagHandle | undefined;
  nametag?.updateLabel(clean);
}

export function stepPeerAvatarMotion(group: THREE.Group, deltaTime: number): void {
  const avatar = group.userData.avatar as HumanoidAvatarInstance | undefined;
  if (!avatar) return;
  const dt = Math.max(0.001, Math.min(0.05, deltaTime));

  const motion = (group.userData.motion as PeerMotionState | undefined) ?? {
    smoothSpeed: 0,
    initialized: false,
    lastX: group.position.x,
    lastY: group.position.y,
    lastZ: group.position.z
  };
  group.userData.motion = motion;

  const dx = motion.initialized ? group.position.x - motion.lastX : 0;
  const dy = motion.initialized ? group.position.y - motion.lastY : 0;
  const dz = motion.initialized ? group.position.z - motion.lastZ : 0;
  motion.initialized = true;
  motion.lastX = group.position.x;
  motion.lastY = group.position.y;
  motion.lastZ = group.position.z;

  const horizSpeed = Math.hypot(dx, dz) / dt;
  const verticalVel = dy / dt;
  const blend = 1 - Math.exp(-12 * dt);
  motion.smoothSpeed += (Math.min(horizSpeed, 14) - motion.smoothSpeed) * blend;

  const emote = group.userData.activeEmote as { id: string; elapsed: number; durationSec: number } | undefined;
  if (emote) {
    // Smooth movement over a bounded step, but expire emotes on elapsed time
    // even if the next frame arrived after a suspended browser tab resumed.
    emote.elapsed += Number.isFinite(deltaTime) ? Math.max(0, deltaTime) : 0;
    if (emote.elapsed >= emote.durationSec) {
      group.userData.activeEmote = undefined;
      avatar.root.rotation.y = 0;
      avatar.stepAnimation(0, 'idle');
      return;
    }
    stepEmoteAnimation(avatar, emote.id, emote.elapsed);
    return;
  }

  avatar.root.rotation.y = 0;
  const previous = captureAvatarPose(avatar);
  if (Math.abs(verticalVel) > 1.35) {
    avatar.setJumpPose(true);
  } else {
    avatar.stepWalkCycle(motion.smoothSpeed > 0.25 ? motion.smoothSpeed : 0, dt);
  }
  blendAvatarPose(previous, dt);
}

export function createPeerAvatar(username: string, userId?: string): THREE.Group {
  const cleanName = (username || 'Player').trim() || 'Player';
  const group = new THREE.Group();
  group.name = `avatar_${cleanName}`;

  const avatar: HumanoidAvatarInstance = buildHumanoidAvatar();
  avatar.root.position.y = PEER_AVATAR_GROUND_OFFSET;
  group.add(avatar.root);

  const nametag = createPeerNametag(cleanName);
  group.add(nametag.sprite);

  let layers: AppliedLayers | null = null;
  group.userData.avatar = avatar;
  group.userData.nametag = nametag;
  group.userData.dispose = () => {
    nametag.dispose();
    layers?.dispose();
    avatar.dispose();
  };

  if (userId) {
    void resolveAppearance(userId)
      .then((resolved) => {
        if (!resolved || !group.parent) return;
        avatar.updateColors(resolved.manifest.colors);
        layers?.dispose();
        layers = applyAppearance(avatar, resolved.descriptors);
      })
      .catch(() => {
        // Keep the starter rig when the manifest cannot be resolved.
      });
  }

  return group;
}
