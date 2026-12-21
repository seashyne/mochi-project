// Expressive procedural humanoid avatar locomotion & soft ground contact shadow.
// Keeps exact rotation.x invariants for idle (0) and jump (-0.7*PI / 0.3) while
// adding alive idle breathing, athletic sprint lean, stride bob, shoulder twist,
// and an ambient-occlusion contact disc under the feet.

import * as THREE from 'three';
import { blinkExplorer } from './explorerLook';
import type { AvatarAnimationState, HumanoidAvatarInstance } from './avatarBuilder';

const BASE_TORSO_Y = 1.4;
const BASE_HEAD_Y = 2.22;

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
  speedHint = 0
): void {
  avatar.state = state;
  blinkExplorer(avatar.parts, state === 'idle' ? timeSeconds : 0);
  const { head, torso, leftArm, rightArm, leftLeg, rightLeg } = avatar.parts;

  // Clear residual tilt from a wave or dance when returning to locomotion.
  torso.rotation.z = 0;
  head.rotation.z = 0;
  if (state === 'walk') {
    const sprintFactor = Math.min(1, Math.max(0, (speedHint - 5.5) / 5.5));
    const swingAmp = 0.48 + sprintFactor * 0.12;
    const angle = Math.sin(timeSeconds * 8) * swingAmp;
    const bob = Math.abs(Math.sin(timeSeconds * 8)) * (0.045 + sprintFactor * 0.03);

    leftArm.rotation.x = -angle;
    rightArm.rotation.x = angle;
    leftArm.rotation.z = -0.07 - sprintFactor * 0.05;
    rightArm.rotation.z = 0.07 + sprintFactor * 0.05;

    leftLeg.rotation.x = angle;
    rightLeg.rotation.x = -angle;

    torso.position.y = BASE_TORSO_Y + bob;
    head.position.y = BASE_HEAD_Y + bob;
    torso.rotation.x = 0.06 + sprintFactor * 0.11;
    torso.rotation.y = Math.sin(timeSeconds * 8) * (0.07 + sprintFactor * 0.05);
    head.rotation.x = -0.03 * sprintFactor;
    head.rotation.y = -torso.rotation.y * 0.45;
  } else if (state === 'jump') {
    leftArm.rotation.x = -Math.PI * 0.7;
    rightArm.rotation.x = -Math.PI * 0.7;
    leftArm.rotation.z = -0.18;
    rightArm.rotation.z = 0.18;
    leftLeg.rotation.x = 0.3;
    rightLeg.rotation.x = 0.3;

    torso.position.y = BASE_TORSO_Y + 0.04;
    head.position.y = BASE_HEAD_Y + 0.04;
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

    torso.position.y = BASE_TORSO_Y + breath * 0.014;
    head.position.y = BASE_HEAD_Y + breath * 0.014;
    torso.rotation.x = 0;
    torso.rotation.y = 0;
    head.rotation.x = breath * 0.015;
    head.rotation.y = Math.sin(timeSeconds * 0.9) * 0.03;
  }
}
