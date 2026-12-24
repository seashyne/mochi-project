import { expect, it } from 'vitest';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import type { RigidBodyOptions } from '../src/engine/physics';

const zero = { x: 0, y: 0, z: 0 };
const sphere = { type: 'sphere' as const, radius: 0.1 };
const wall = { type: 'box' as const, halfExtents: { x: 0.01, y: 4, z: 2 } };
function setup() {
  const w = new PhysicsWorld(zero);
  w.maxSubSteps = 1;
  const add = (patch: Partial<RigidBodyOptions>) => w.addBody(new RigidBody({
    shape: sphere, material: { friction: 0, restitution: 0 },
    angularDamping: 0, linearDamping: 0, ...patch
  }));
  return { w, add };
}

it('limits repeated ricochets without freezing other motion or missing later triggers', () => {
  const { w, add } = setup();
  const material = { friction: 0, restitution: 1 };
  for (const x of [-1, 1]) add({ type: 'static', position: { x }, shape: wall, material });
  const ball = add({ velocity: { x: 200 }, material });
  const free = add({ position: { y: 10 }, velocity: { x: 5 } });
  add({ type: 'static', isTrigger: true, position: { x: 4, y: 10 } });
  const events: string[] = [];
  w.onTrigger(e => events.push(e.type));
  w.step(1);
  expect(Math.abs(ball.position.x)).toBeLessThan(0.9);
  expect(free.position.x).toBeCloseTo(5);
  expect(events).toEqual(['enter']);
  expect(w.getBody(ball.id)).toBe(ball);
  const before = ball.position.x;
  w.step(0.001);
  expect(Math.abs(ball.position.x - before)).toBeCloseTo(0.2);
});

it('transfers speed at the contact radius of a driven bar', () => {
  for (const distance of [1, 3]) {
    const { w, add } = setup();
    const bar = add({ type: 'kinematic', shape: wall, angularVelocity: { z: -2 } });
    const ball = add({ position: { x: 0.11, y: distance } });
    w.step(0.02);
    expect(ball.velocity.x).toBeCloseTo(2 * distance, 4);
    expect(bar.angularVelocity.z).toBe(-2);
    expect(bar.rotation.z).toBeCloseTo(-0.04);
  }
});

it('keeps linear momentum and transfers spin at a dynamic contact', () => {
  const { w, add } = setup();
  const bar = add({ shape: wall, angularVelocity: { z: -2 } });
  const ball = add({ position: { x: 0.11, y: 2 } });
  w.step(0.02);
  expect(ball.velocity.x).toBeGreaterThan(0);
  expect(bar.velocity.x + ball.velocity.x).toBeCloseTo(0);
  expect(bar.angularVelocity.z).toBeGreaterThan(-2);
  expect(bar.angularVelocity.z).toBeLessThan(0);
});

it('clips platform carry at a thin wall and queues only the visible touch', () => {
  const { w, add } = setup();
  add({ type: 'kinematic', velocity: { x: 10 }, position: { y: -0.5 },
    shape: { type: 'box', halfExtents: { x: 10, y: 0.5, z: 2 } } });
  const player = add({ position: { y: 0.1 } });
  add({ type: 'static', shape: wall, position: { x: 2 } });
  for (const x of [1, 3]) add({ type: 'static', shape: wall, isTrigger: true, id: String(x), position: { x } });
  const events: string[] = [];
  w.onTrigger(e => { if (e.visitorBodyId === player.id) events.push(e.triggerBodyId); });
  const controller = new CharacterPhysicsController(player, w);
  controller.update(zero, false, false, 0.5);
  expect(player.position.x).toBeCloseTo(1.89);
  expect(events).toEqual([]);
  w.step(0.01);
  expect(events).toEqual(['1']);
});

it('keeps scripted displacement separate from velocity and explicit teleportation', () => {
  const { w, add } = setup();
  const mover = add({ velocity: { z: 7 } });
  add({ shape: wall, type: 'static', position: { x: 1 }, isPassThrough: true });
  add({ shape: wall, type: 'kinematic', position: { x: 2 }, velocity: { x: 100 } });
  expect(w.moveSwept(mover, { ...zero, x: 10 })).toBeCloseTo(0.189);
  expect(mover.velocity.z).toBe(7);
  mover.setPosition(10, 0, 0);
  expect(mover.position.x).toBe(10);
});
