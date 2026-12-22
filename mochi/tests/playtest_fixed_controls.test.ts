import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { PlaytestPlayer } from '../src/engine/runtime/playtestPlayer';
import { PlaytestPhysicsStep } from '../src/engine/runtime/playtestPhysicsStep';
import { PLAYER_RADIUS } from '../src/engine/runtime/playerBody';
import { FollowCamera } from '../src/engine/camera/followCamera';
import type { SeatRuntime } from '../src/engine/runtime/seatRuntime';

afterEach(() => vi.unstubAllGlobals());

it('keeps the Playtest avatar airborne at zero vertical speed and poses it on a seat', () => {
  const player = new PlaytestPlayer(new PhysicsWorld(), new THREE.Scene(), { x: 0, y: 5, z: 0 });
  try {
    player.setVelocity(3, 0, 0);
    player.syncVisual(1 / 60);
    expect(player.avatar.state).toBe('jump');
    const seats = { stepSeatedFrame: () => true } as SeatRuntime;
    player.stepInput(1 / 60, 0, seats);
    player.syncVisual(1 / 60);
    expect(player.avatar.parts.leftLeg.rotation.x).toBeGreaterThan(-1);
    expect(player.avatar.parts.leftLeg.rotation.x).toBeLessThan(0);
    for (let frame = 0; frame < 24; frame++) player.syncVisual(1 / 60);
    expect(player.avatar.parts.leftLeg.rotation.x).toBeCloseTo(-Math.PI * 0.45, 3);
    expect(player.avatar.parts.rightLeg.rotation.x).toBeCloseTo(-Math.PI * 0.45, 3);
  } finally {
    player.dispose();
  }
});

it('reaches the same blended jump pose after equal time at 30, 60, and 120 FPS', () => {
  const angles = [30, 60, 120].map(fps => {
    const player = new PlaytestPlayer(new PhysicsWorld(), new THREE.Scene(), { x: 0, y: 5, z: 0 });
    try {
      player.setVelocity(0, 8, 0);
      for (let frame = 0; frame < fps / 10; frame++) player.syncVisual(1 / fps);
      return player.avatar.parts.leftArm.rotation.x;
    } finally {
      player.dispose();
    }
  });
  expect(angles[0]).toBeLessThan(-1.5);
  expect(angles[0]).toBeGreaterThan(-2.1);
  expect(angles[1]).toBeCloseTo(angles[0], 2);
  expect(angles[2]).toBeCloseTo(angles[0], 2);
});

it('keeps Studio Playtest movement independent of render cadence', () => {
  const browser = new EventTarget();
  vi.stubGlobal('window', browser);
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLTextAreaElement', class {});
  const distances = [30, 60, 120].map(fps => {
    const physics = new PhysicsWorld();
    const scene = new THREE.Scene();
    const world = new RuntimeWorld(scene, physics);
    physics.addBody(new RigidBody({
      id: 'floor', type: 'static', position: { x: 0, y: -0.5, z: 0 },
      shape: { type: 'box', halfExtents: { x: 100, y: 0.5, z: 100 } }
    }));
    const player = new PlaytestPlayer(physics, scene, { x: 0, y: PLAYER_RADIUS - 1, z: 0 });
    const stepper = new PlaytestPhysicsStep();
    const camera = new FollowCamera();
    stepper.reset(player);
    try {
      // The short space press and movement are both processed by the first fixed step.
      browser.dispatchEvent(Object.assign(new Event('keydown'), { key: ' ', repeat: false }));
      browser.dispatchEvent(Object.assign(new Event('keyup'), { key: ' ' }));
      browser.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ไ', code: 'KeyW', repeat: false }));
      stepper.advance(1 / 240, physics, world, player, camera, null);
      expect(player.getPosition().y).toBeCloseTo(PLAYER_RADIUS);
      for (let i = 0; i < fps; i++) stepper.advance(1 / fps, physics, world, player, camera, null);
      const distance = player.getPosition().z;
      expect(player.getPosition().y).toBeGreaterThan(1);
      return distance;
    } finally {
      player.dispose();
      world.clear();
      physics.clear();
    }
  });
  expect(distances[0]).toBeGreaterThan(4);
  expect(distances[1]).toBeCloseTo(distances[0], 5);
  expect(distances[2]).toBeCloseTo(distances[0], 5);
});

it('uses the updated orbital camera yaw on the same movement tick', () => {
  const physics = new PhysicsWorld();
  const scene = new THREE.Scene();
  const world = new RuntimeWorld(scene, physics);
  const player = new PlaytestPlayer(physics, scene, { x: 0, y: 1, z: 0 });
  const stepper = new PlaytestPhysicsStep();
  const camera = new FollowCamera();
  const axes = vi.spyOn(player, 'getMoveAxes').mockReturnValue({ x: 1, y: 0 });
  stepper.reset(player);
  try {
    stepper.advance(1 / 60, physics, world, player, camera, null, 'orbital');
    expect(camera.getYaw()).toBeLessThan(0);
    expect(player.getVelocity().x).toBeLessThan(0);
    expect(player.getVelocity().z).toBeLessThan(0);
  } finally {
    axes.mockRestore();
    player.dispose();
  }
});
