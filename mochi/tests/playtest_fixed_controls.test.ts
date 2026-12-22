import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { PlaytestPlayer } from '../src/engine/runtime/playtestPlayer';
import { PlaytestPhysicsStep } from '../src/engine/runtime/playtestPhysicsStep';
import { PLAYER_RADIUS } from '../src/engine/runtime/playerBody';

afterEach(() => vi.unstubAllGlobals());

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
    stepper.reset(player);
    try {
      // The short space press and movement are both processed by the first fixed step.
      browser.dispatchEvent(Object.assign(new Event('keydown'), { key: ' ', repeat: false }));
      browser.dispatchEvent(Object.assign(new Event('keyup'), { key: ' ' }));
      browser.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ไ', code: 'KeyW', repeat: false }));
      stepper.advance(1 / 240, physics, world, player, 0, null);
      expect(player.getPosition().y).toBeCloseTo(PLAYER_RADIUS);
      for (let i = 0; i < fps; i++) stepper.advance(1 / fps, physics, world, player, 0, null);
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
