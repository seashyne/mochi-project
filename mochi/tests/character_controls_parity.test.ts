// Screen-projection proof suite for third-person character movement, camera orbit,
// wheel zoom, and attached avatar anatomy in Three.js right-handed world space.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { computeCameraRelativeVelocity } from '../src/engine/physics/characterController';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { InputController } from '../src/engine/inputController';

describe('Third-Person Screen-Space Control Parity (Three.js Right-Handed Proof)', () => {
  it('moves character toward screen-RIGHT on D (+strafe) and screen-LEFT on A (-strafe) at every yaw', () => {
    const threeCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    const yaws = [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3, (3 * Math.PI) / 2];

    for (const yaw of yaws) {
      const follow = new FollowCamera({ target: { x: 0, y: 1, z: 0 }, theta: yaw, phi: 1.12, radius: 7.5 });
      follow.teleportToTarget();
      follow.update(threeCam, 1);
      threeCam.updateMatrixWorld(true);
      threeCam.updateProjectionMatrix();

      const originNdc = new THREE.Vector3(0, 1, 0).project(threeCam);

      // Press D (strafe = +1) -> must project to POSITIVE screen X (RIGHT)
      const rightVel = computeCameraRelativeVelocity({ forward: 0, strafe: 1 }, yaw, 7.5);
      const rightPos = new THREE.Vector3(rightVel.vx * 0.2, 1, rightVel.vz * 0.2).project(threeCam);
      expect(rightPos.x).toBeGreaterThan(originNdc.x + 0.05);

      // Press A (strafe = -1) -> must project to NEGATIVE screen X (LEFT)
      const leftVel = computeCameraRelativeVelocity({ forward: 0, strafe: -1 }, yaw, 7.5);
      const leftPos = new THREE.Vector3(leftVel.vx * 0.2, 1, leftVel.vz * 0.2).project(threeCam);
      expect(leftPos.x).toBeLessThan(originNdc.x - 0.05);

      // Press W (forward = +1) -> must move FURTHER AWAY from camera (into screen)
      const fwdVel = computeCameraRelativeVelocity({ forward: 1, strafe: 0 }, yaw, 7.5);
      const distBefore = threeCam.position.distanceTo(new THREE.Vector3(0, 1, 0));
      const distAfterFwd = threeCam.position.distanceTo(new THREE.Vector3(fwdVel.vx * 0.2, 1, fwdVel.vz * 0.2));
      expect(distAfterFwd).toBeGreaterThan(distBefore);

      // Press S (forward = -1) -> must move CLOSER to camera
      const backVel = computeCameraRelativeVelocity({ forward: -1, strafe: 0 }, yaw, 7.5);
      const distAfterBack = threeCam.position.distanceTo(new THREE.Vector3(backVel.vx * 0.2, 1, backVel.vz * 0.2));
      expect(distAfterBack).toBeLessThan(distBefore);
    }
  });

  it('turns camera RIGHT on positive mouse dx and tilts UP on negative mouse dy', () => {
    const threeCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    const follow = new FollowCamera({ target: { x: 0, y: 1, z: 0 }, theta: 0, phi: 1.12, radius: 7.5 });
    follow.teleportToTarget();
    follow.update(threeCam, 1);
    threeCam.updateMatrixWorld(true);

    // Fixed landmark straight ahead at (0, 1, 10) starts centered on screen
    const landmarkBefore = new THREE.Vector3(0, 1, 10).project(threeCam);
    expect(Math.abs(landmarkBefore.x)).toBeLessThan(0.05);

    // Drag/move mouse RIGHT (+dx) -> camera looks RIGHT -> landmark shifts LEFT on screen (negative X)
    follow.orbit(60, 0);
    follow.teleportToTarget();
    follow.update(threeCam, 1);
    threeCam.updateMatrixWorld(true);
    const landmarkAfterRight = new THREE.Vector3(0, 1, 10).project(threeCam);
    expect(landmarkAfterRight.x).toBeLessThan(-0.1);

    // Move mouse UP (-dy) -> camera drops lower to look UP -> phi increases
    const phiBefore = follow.getPitch();
    follow.orbit(0, -40);
    expect(follow.getPitch()).toBeGreaterThan(phiBefore);
  });

  it('attaches avatar arms flush with torso shoulders and rests feet cleanly above ground', () => {
    const avatar = buildHumanoidAvatar();
    // Torso half-width = 0.425, arm half-width = 0.175 => flush shoulder X ~ 0.60-0.64 (not detached 0.9!)
    expect(Math.abs(avatar.parts.leftArm.position.x)).toBeLessThanOrEqual(0.65);
    expect(Math.abs(avatar.parts.rightArm.position.x)).toBeLessThanOrEqual(0.65);
    expect(avatar.parts.leftArm.position.y).toBeGreaterThan(1.7);
    expect(avatar.parts.leftLeg.position.y).toBeGreaterThan(0.8);
    avatar.dispose();
  });

  it('exposes wheelDelta and isLocked in InputController poll snapshot', () => {
    const input = new InputController();
    const state = input.poll();
    expect(state.pointer.wheelDelta).toBe(0);
    expect(state.pointer.isLocked).toBe(false);
  });
});
