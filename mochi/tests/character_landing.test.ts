import { describe, expect, it } from 'vitest';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { createPlayerRigidBody, PLAYER_RADIUS } from '../src/engine/runtime/playerBody';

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

describe.each(['auto', 'always', 'off'] as const)('platform edges with CCD %s', (mode) => {
  it('keeps falling until the real contact at the curved side of the player collider', () => {
    const world = new PhysicsWorld();
    world.ccdMode = mode;
    world.addBody(new RigidBody({
      id: 'edge', type: 'static', position: { x: 0, y: -0.5, z: 0 },
      shape: { type: 'box', halfExtents: { x: 0.5, y: 0.5, z: 4 } }
    }));
    const edgeOffset = 0.32;
    const body = world.addBody(createPlayerRigidBody('rider', { x: 0.5 + edgeOffset, y: PLAYER_RADIUS, z: 0 }));
    const controller = new CharacterPhysicsController(body, world);
    const contactY = Math.sqrt(PLAYER_RADIUS ** 2 - edgeOffset ** 2);
    const dt = 1 / 60;
    for (let tick = 0; tick < 6; tick++) {
      const vy = body.velocity.y;
      controller.update({ x: 0, y: 0 }, false, false, dt);
      expect(controller.getGrounded()).toBe(false);
      expect(body.velocity.y).toBe(vy);
      world.step(dt);
    }
    expect(body.position.y).toBeLessThanOrEqual(contactY + 0.001);
    controller.update({ x: 0, y: 0 }, false, false, dt);
    expect(controller.getGrounded()).toBe(true);
  });
});
