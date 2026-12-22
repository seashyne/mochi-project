import { describe, expect, it } from 'vitest';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';

function flatWorld(gravityY = -18): PhysicsWorld {
  const world = new PhysicsWorld({ x: 0, y: gravityY, z: 0 });
  world.addBody(new RigidBody({
    id: 'floor',
    type: 'static',
    position: { x: 0, y: 0, z: 0 },
    shape: { type: 'box', halfExtents: { x: 30, y: 0.5, z: 30 } }
  }));
  return world;
}

function player(world: PhysicsWorld, x = 0, y = 1, z = 0) {
  const body = new RigidBody({
    id: 'player',
    type: 'dynamic',
    position: { x, y, z },
    shape: { type: 'sphere', radius: 0.5 },
    material: { friction: 0.4, restitution: 0 }
  });
  world.addBody(body);
  return { body, controller: new CharacterPhysicsController(body, world) };
}

describe('character landing', () => {
  it.each(['auto', 'always', 'off'] as const)('falls to the floor without braking in midair with CCD %s', (mode) => {
    const world = flatWorld();
    world.ccdMode = mode;
    const { body, controller } = player(world, 0, 2.4, 0);
    let landedAt = 0;
    for (let step = 1; step <= 40; step++) {
      const { y } = body.position;
      const fallSpeed = body.velocity.y;
      controller.update({ x: 0, y: 0 }, false, false, 1 / 60);
      if (y > 1.001 && fallSpeed < 0) {
        expect(body.velocity.y).toBe(fallSpeed);
        expect(controller.getGrounded()).toBe(false);
      }
      world.step(1 / 60);
      if (body.position.y < 1.001 && !landedAt) landedAt = step;
    }
    expect(landedAt).toBe(24);
    expect(Math.abs(body.position.y - 1)).toBeLessThanOrEqual(world.linearSlop + 0.001);
    expect(controller.getGrounded()).toBe(true);
  });
});
