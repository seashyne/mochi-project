// Expressive procedural humanoid avatar locomotion & soft ground contact shadow.
// Keeps exact rotation.x invariants for idle (0) and jump (-0.7*PI / 0.3) while
// adding alive idle breathing, athletic sprint lean, stride bob, shoulder twist,
// and an ambient-occlusion contact disc under the feet.

import * as THREE from 'three';
import { blinkExplorer } from './explorerLook';
import type { AvatarAnimationState, HumanoidAvatarInstance } from './avatarBuilder';
import type { CharacterPhysicsController } from '../physics/characterController';
import { applySeatedAvatarPose } from './avatarToolMount';
import { blendAvatarPose, captureAvatarPose } from './avatarPoseBlend';

const BASE_TORSO_Y = 1.4;
const BASE_HEAD_Y = 2.22;
export const AVATAR_SHOULDER_HEIGHT = 1.84;
const LANDING_DURATION = 0.18;
const landingStates = new WeakMap<HumanoidAvatarInstance, { airborne: boolean; landingTime: number }>();

function offsetUpperBody(avatar: HumanoidAvatarInstance, offset: number): void {
  avatar.parts.torso.position.y = BASE_TORSO_Y + offset;
  avatar.parts.head.position.y = BASE_HEAD_Y + offset;
  avatar.parts.leftArm.position.y = AVATAR_SHOULDER_HEIGHT + offset;
  avatar.parts.rightArm.position.y = AVATAR_SHOULDER_HEIGHT + offset;
}

let cachedShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture | null {
  if (cachedShadowTex) return cachedShadowTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(8, 12, 22, 0.48)');
  grad.addColorStop(0.55, 'rgba(8, 12, 22, 0.22)');
  grad.addColorStop(1, 'rgba(8, 12, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  cachedShadowTex = new THREE.CanvasTexture(canvas);
  cachedShadowTex.needsUpdate = true;
  return cachedShadowTex;
}

export function createAvatarContactShadow(): { mesh: THREE.Mesh; dispose: () => void } {
  const geom = new THREE.PlaneGeometry(1.45, 1.45);
  const tex = getContactShadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    ...(tex ? { map: tex } : {}),
    color: tex ? 0xffffff : 0x0b101b,
    transparent: true,
    opacity: tex ? 0.92 : 0.26,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'avatar_contact_shadow';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.02, 0);
  mesh.renderOrder = 1;
  return {
    mesh,
    dispose: () => {
      geom.dispose();
      mat.dispose();
    }
  };
}

export function applyHumanoidPose(
  avatar: HumanoidAvatarInstance,
  timeSeconds: number,
  state: AvatarAnimationState,
  speedHint = 5.5
): void {
  avatar.state = state;
  blinkExplorer(avatar.parts, state === 'idle' ? timeSeconds : 0);
  const { head, torso, leftArm, rightArm, leftLeg, rightLeg } = avatar.parts;

  // Clear residual tilt from a wave or dance when returning to locomotion.
  torso.rotation.z = 0;
  head.rotation.z = 0;
  if (state === 'walk') {
    const sprintFactor = Math.min(1, Math.max(0, (speedHint - 5.5) / 5.5));
    const strideScale = Math.min(speedHint / 3, 1);
    const swingAmp = (0.48 + sprintFactor * 0.12) * strideScale;
    const stride = Math.sin(timeSeconds * 8);
    const angle = stride * swingAmp;
    const bob = Math.abs(stride) * (0.045 + sprintFactor * 0.03) * strideScale;

    leftArm.rotation.x = -angle;
    rightArm.rotation.x = angle;
    leftArm.rotation.z = -0.07 - sprintFactor * 0.05;
    rightArm.rotation.z = 0.07 + sprintFactor * 0.05;

    leftLeg.rotation.x = angle;
    rightLeg.rotation.x = -angle;

    offsetUpperBody(avatar, bob);
    torso.rotation.x = 0.06 + sprintFactor * 0.11;
    torso.rotation.y = stride * (0.07 + sprintFactor * 0.05) * strideScale;
    head.rotation.x = -0.03 * sprintFactor;
    head.rotation.y = -torso.rotation.y * 0.45;
  } else if (state === 'jump') {
    leftArm.rotation.x = -Math.PI * 0.7;
    rightArm.rotation.x = -Math.PI * 0.7;
    leftArm.rotation.z = -0.18;
    rightArm.rotation.z = 0.18;
    leftLeg.rotation.x = 0.3;
    rightLeg.rotation.x = 0.3;

    offsetUpperBody(avatar, 0.04);
    torso.rotation.x = -0.06;
    torso.rotation.y = 0;
    head.rotation.x = -0.05;
    head.rotation.y = 0;
  } else {
    const breath = Math.sin(timeSeconds * 2.2);
    leftArm.rotation.x = 0;
    rightArm.rotation.x = 0;
    leftArm.rotation.z = -0.045 - breath * 0.016;
    rightArm.rotation.z = 0.045 + breath * 0.016;
    leftLeg.rotation.x = 0;
    rightLeg.rotation.x = 0;

    offsetUpperBody(avatar, breath * 0.014);
    torso.rotation.x = 0;
    torso.rotation.y = 0;
    head.rotation.x = breath * 0.015;
    head.rotation.y = Math.sin(timeSeconds * 0.9) * 0.03;
  }
}

export function stepCharacterLocomotion(
  avatar: HumanoidAvatarInstance,
  controller: CharacterPhysicsController,
  dt: number,
  seated = false
): void {
  const { type, velocity } = controller.body;
  const active = !seated && type !== 'kinematic';
  const climbing = active && controller.getClimbing();
  const grounded = active && controller.getGrounded();
  const airborne = active && !climbing && !grounded;
  let motion = landingStates.get(avatar);
  if (!motion) {
    motion = { airborne: false, landingTime: 0 };
    landingStates.set(avatar, motion);
  }
  const previous = captureAvatarPose(avatar);

  if (airborne) {
    avatar.setJumpPose(true);
    const fall = Math.min(1, Math.max(0, -velocity.y / 6));
    avatar.parts.leftArm.rotation.x += fall * 1.4;
    avatar.parts.rightArm.rotation.x += fall * 1.4;
    avatar.parts.leftLeg.rotation.x -= fall * 0.22;
    avatar.parts.torso.rotation.x += fall * 0.18;
  } else {
    const speed = !active ? 0 : climbing ? Math.abs(velocity.y) : Math.hypot(velocity.x, velocity.z);
    avatar.stepWalkCycle(speed, dt);
    if (climbing) {
      const reach = Math.sin(avatar.walkPhase * 8) * Math.min(speed / 3, 1) * 0.38;
      avatar.parts.leftArm.rotation.x = -1.95 + reach;
      avatar.parts.rightArm.rotation.x = -1.95 - reach;
    }
    if (seated) applySeatedAvatarPose(avatar);
  }

  if (!grounded || climbing) motion.landingTime = 0;
  else if (motion.airborne) motion.landingTime = LANDING_DURATION;
  if (motion.landingTime > 0) {
    motion.landingTime = Math.max(0, motion.landingTime - dt);
    const compression = Math.sin(Math.PI * motion.landingTime / LANDING_DURATION);
    const bob = avatar.parts.torso.position.y - BASE_TORSO_Y;
    offsetUpperBody(avatar, bob - compression * 0.065);
    avatar.parts.torso.rotation.x += compression * 0.12;
  }
  motion.airborne = airborne;
  blendAvatarPose(previous, dt);
}
