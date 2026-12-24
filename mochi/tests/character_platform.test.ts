import { describe, expect, it } from 'vitest';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { createPlayerRigidBody, PLAYER_RADIUS } from '../src/engine/runtime/playerBody';

function turntable(mode: PhysicsWorld['ccdMode']) {
  const world = new PhysicsWorld();
  world.ccdMode = mode;
  const platform = world.addBody(new RigidBody({
    id: 'turntable', type: 'kinematic', position: { x: 0, y: -0.5, z: 0 },
    shape: { type: 'box', halfExtents: { x: 5, y: 0.5, z: 5 } },
    angularVelocity: { y: Math.PI / 2 }, material: { friction: 0, restitution: 0 }
  }));
  const body = world.addBody(createPlayerRigidBody('rider', { x: 2, y: PLAYER_RADIUS, z: 0 }));
  body.material.friction = 0;
  const controller = new CharacterPhysicsController(body, world);
  return { body, controller, platform, world };
}

describe('rotating platforms', () => {
  it.each(['auto', 'always', 'off'] as const)('carries a stationary rider around its pivot with CCD %s', (mode) => {
    const { world, body, controller, platform } = turntable(mode);
    platform.velocity.x = 1;
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) {
      controller.update({ x: 0, y: 0 }, false, false, dt);
      world.step(dt);
    }
    expect(platform.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(body.position.x - platform.position.x).toBeCloseTo(0, 2);
    expect(body.position.z).toBeCloseTo(-2, 2);
    expect(controller.getGrounded()).toBe(true);
  });

  it('clips rotational carry at a stationary wall', () => {
    const { world, body, controller } = turntable('auto');
    world.addBody(new RigidBody({
      id: 'wall', type: 'static', position: { x: 1, y: 1, z: -1 },
      shape: { type: 'box', halfExtents: { x: 5, y: 1, z: 0.02 } }
    }));
    controller.update({ x: 0, y: 0 }, false, false, 0.5);
    expect(body.position.z).toBeCloseTo(-0.38, 2);
  });
});
