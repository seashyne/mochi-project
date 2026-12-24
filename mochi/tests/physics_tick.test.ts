import { expect, it, vi } from 'vitest';
import { RigidBody } from '../src/engine/physics/body';
import { PhysicsWorld } from '../src/engine/physics/world';
import { CharacterPhysicsController } from '../src/engine/physics/characterController';

const zero = { x: 0, y: 0, z: 0 };
const shape = { type: 'sphere' as const, radius: 0.05 };

it('integrates loads over a whole tick and interpolates from the tick start', () => {
  const world = new PhysicsWorld(zero);
  const body = world.addBody(new RigidBody({
    shape, mass: 2, velocity: { x: 30 }, linearDamping: 0, angularDamping: 0
  }));
  body.applyForce({ ...zero, y: 120 });
  body.applyTorque({ ...zero, z: 180 });
  world.step(1 / 60);
  expect(body.velocity.y).toBeCloseTo(1);
  expect(body.angularVelocity.z).toBeCloseTo(1);
  expect(body.interpolatePosition(0.5).x).toBeCloseTo(0.25);
  world.step(1 / 60);
  expect(body.velocity.y).toBeCloseTo(1);
  expect(body.angularVelocity.z).toBeCloseTo(1);
});

it.each([true, false])('stops a small sphere at a thin wall, launch force %s', (launch) => {
  const world = new PhysicsWorld(zero);
  world.addBody(new RigidBody({
    type: 'static', position: { x: 0.125 },
    shape: { type: 'box', halfExtents: { x: 0.005, y: 1, z: 1 } }
  }));
  const ball = world.addBody(new RigidBody({ shape, velocity: { x: launch ? 0 : 30 } }));
  if (launch) ball.applyForce({ ...zero, x: 1800 });
  world.step(1 / 60);
  expect(ball.position.x).toBeLessThan(0.1);
  expect(ball.position.x).toBeGreaterThan(0);
});

it.each(['weld', 'hinge'] as const)('binds %s at the authored offset before integration', kind => {
  const world = new PhysicsWorld(zero);
  world.addConstraint({
    id: 'joint', kind, bodyAId: 'a', bodyBId: 'b', stiffness: 1, damping: 1,
    axis: { ...zero, y: 1 }, anchor: null, restLength: 1
  });
  world.addBody(new RigidBody({ id: 'physics_a', type: 'static', shape }));
  const b = world.addBody(new RigidBody({ id: 'b', position: { x: 1 }, velocity: { x: 2 }, shape }));
  world.step(1 / 60);
  expect(b.position.x).toBeCloseTo(1);
  expect(b.velocity.x).toBeCloseTo(0);
});

it('jumps without buffering and skips ground queries during ascent', () => {
  const world = new PhysicsWorld(zero);
  world.addBody(new RigidBody({
    type: 'static', position: { y: -1 }, shape: { type: 'box', halfExtents: { x: 2, y: 1, z: 2 } }
  }));
  const body = world.addBody(new RigidBody({ shape, position: { y: shape.radius } }));
  const controller = new CharacterPhysicsController(body, world, { jumpBufferSec: 0 });
  const probes = vi.spyOn(world, 'raycastBatch');
  controller.update(zero, true, false, 1 / 60);
  expect(body.velocity.y).toBeGreaterThan(0);
  controller.update(zero, false, false, 1 / 60);
  const groundBatches = probes.mock.calls.filter(([rays]) => rays.every(ray => ray.direction.y === -1));
  expect(groundBatches).toHaveLength(1);
});

it('supports a stack of five boxes under sustained gravity', () => {
  const world = new PhysicsWorld();
  const box = { type: 'box' as const, halfExtents: { x: 0.5, y: 0.5, z: 0.5 } };
  world.addBody(new RigidBody({ type: 'static', shape: box }));
  const stack = Array.from({ length: 5 }, (_, index) =>
    world.addBody(new RigidBody({ shape: box, position: { y: index + 1 } }))
  );
  for (let i = 0; i < 240; i++) world.step(1 / 60);
  expect(Math.abs(stack[4].velocity.y)).toBeLessThan(0.3);
  expect(stack[4].position.y).toBeGreaterThan(4.9);
});
