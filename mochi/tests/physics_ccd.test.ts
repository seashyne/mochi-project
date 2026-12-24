import { beforeAll, expect, it } from 'vitest';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import type { ColliderShape, RigidBodyOptions } from '../src/engine/physics/types';
import { castTs, convexCast } from '../src/engine/physics/convexCast';
import { getWasmKernel, initWasmPhysics } from '../src/engine/physics/wasmPhysics';

const zero = { x: 0, y: 0, z: 0 };
const sphere = { type: 'sphere' as const, radius: 0.1 };
const wall = { type: 'box' as const, halfExtents: { x: 0.001, y: 4, z: 4 } };
const shapes: ColliderShape[] = [
  sphere, { type: 'box', halfExtents: { x: 0.1, y: 0.2, z: 0.15 } },
  { type: 'cylinder', radius: 0.1, radiusZ: 0.15, halfHeight: 0.2 }
];
function world() {
  const w = new PhysicsWorld(zero);
  w.maxSubSteps = 1;
  return w;
}
function body(patch: Partial<RigidBodyOptions>) {
  return new RigidBody({ shape: sphere, linearDamping: 0, angularDamping: 0,
    material: { friction: 0, restitution: 0 }, ...patch });
}
beforeAll(async () => {
  expect(await initWasmPhysics()).toBe(true);
  expect(getWasmKernel()?.convex_cast).toBeTypeOf('function');
});

for (const shape of shapes) for (const target of shapes) {
  it(`casts ${shape.type} against moving ${target.type} without substeps`, () => {
    const w = world();
    const a = w.addBody(body({ shape, position: { x: -10 }, velocity: { x: 2000 } }));
    const b = w.addBody(body({ shape: target, position: { x: 10 }, velocity: { x: -2000 } }));
    for (const cast of [castTs, convexCast]) {
      const hit = cast(a, b, 0.01);
      expect(hit?.time).toBeCloseTo(0.495, 6);
      expect(hit?.normal.x).toBeCloseTo(1);
    }
    w.step(0.01);
    expect(a.position.x).toBeCloseTo(-0.1);
    expect(b.position.x).toBeCloseTo(0.1);
  });
}

it('continues a reflected trajectory and respects occluded triggers', () => {
  const w = world();
  const material = { restitution: 1, friction: 0 };
  for (const x of [-1, 1]) w.addBody(body({ type: 'static', shape: wall, position: { x }, material }));
  for (const x of [0.5, 1.5]) {
    w.addBody(body({ id: String(x), type: 'static', shape: wall, position: { x }, isTrigger: true }));
  }
  const events: string[] = [];
  w.onTrigger(e => events.push(e.triggerBodyId));
  const ball = w.addBody(body({ velocity: { x: 320 }, material }));
  w.step(0.01);
  expect(ball.position.x).toBeCloseTo(-0.396, 5);
  expect(ball.velocity.x).toBeCloseTo(320);
  expect(events).toEqual(['0.5']);
});

it('slides along a rotated thin plate', () => {
  const w = world();
  w.addBody(body({ shape: wall, type: 'static', rotation: { z: Math.PI / 4 } }));
  const ball = w.addBody(body({ position: { x: -3 }, velocity: { x: 600 } }));
  w.step(0.01);
  expect(ball.velocity.x).toBeCloseTo(300, 2);
  expect(ball.velocity.y).toBeCloseTo(-300, 2);
});

it('rejects a swept bounds corner miss', () => {
  const a = body({ position: { x: -5, y: 4.08, z: 4.08 }, velocity: { x: 1000 } });
  const b = body({ type: 'static', shape: wall });
  for (const cast of [castTs, convexCast]) expect(cast(a, b, 0.01)).toBeNull();
});

it('detects a rotating bar even when its end poses both miss', () => {
  const w = world();
  const bar = w.addBody(body({ shape: wall, angularVelocity: { z: Math.PI } }));
  const obstacle = w.addBody(body({ type: 'static', position: { x: 2 } }));
  const hit = convexCast(bar, obstacle, 1);
  expect(hit?.time).toBeCloseTo(Math.acos(0.101 / 2) / Math.PI, 5);
  expect(castTs(bar, obstacle, 1)?.time).toBeCloseTo(hit!.time, 6);
  w.step(1);
  expect(bar.rotation.z).toBeCloseTo(hit!.time * Math.PI, 5);
});

it('handles driven walls, pass-through objects, player filtering and disabled touch', () => {
  const w = world();
  w.allowPlayerCollisions = false;
  const userData = { isPlayer: true };
  const ball = w.addBody(body({ userData }));
  for (const patch of [{ isPassThrough: true }, { userData }, { isTrigger: true, canTouch: false }]) {
    w.addBody(body({ ...patch, type: 'kinematic', position: { x: -2 }, velocity: { x: 500 }, shape: wall }));
  }
  const events: string[] = [];
  w.onTrigger(e => events.push(e.type));
  w.step(0.01);
  expect(ball.position.x).toBe(0);
  expect(events).toEqual([]);
  w.addBody(body({ type: 'kinematic', position: { x: -2 }, velocity: { x: 500 }, shape: wall }));
  w.step(0.01);
  expect(ball.position.x).toBeCloseTo(3.101);
});

it('keeps the reference and kernel aligned on oblique and grazing paths', () => {
  for (let i = 0; i < 90; i++) {
    const a = body({ shape: shapes[i % 3], position: { x: -5, y: (i % 10) * 0.055 },
      velocity: { x: 100 }, rotation: { y: i * 0.16 } });
    const b = body({ shape: shapes[Math.floor(i / 3) % 3], rotation: { z: i * 0.15 } });
    const ref = castTs(a, b, 0.1);
    const hit = convexCast(a, b, 0.1);
    expect(Boolean(hit)).toEqual(Boolean(ref));
    if (ref) {
      expect(hit?.time).toBeCloseTo(ref.time, 5);
      expect(hit?.normal.x).toBeCloseTo(ref.normal.x, 3);
    }
  }
});

it('benchmarks packed kernel and reference casts', () => {
  const a = body({ position: { x: -10, y: 0.7 }, velocity: { x: 1500 } });
  const b = body({ type: 'static', shape: wall, rotation: { z: 0.37 } });
  for (const cast of [castTs, convexCast]) {
    for (let i = 0; i < 500; i++) cast(a, b, 0.01);
    const start = performance.now();
    let sum = 0;
    for (let i = 0; i < 10000; i++) sum += cast(a, b, 0.01)!.time;
    console.info(cast.name, performance.now() - start, 'ms / 10000 casts');
    expect(sum).toBeGreaterThan(0);
  }
});

it('can force CCD for a slow grazing trigger with both endpoints clear', () => {
  const w = world();
  w.ccdMode = 'always';
  w.addBody(body({ type: 'static', isTrigger: true }));
  w.addBody(body({ position: { x: -0.01, y: 0.1999 }, velocity: { x: 0.02 } }));
  const events: string[] = [];
  w.onTrigger(e => events.push(e.type));
  w.step(1);
  w.step(1);
  expect(events).toEqual(['enter', 'exit']);
});

it('lets a separating sphere leave initial overlap without trapping other movers', () => {
  const w = world();
  w.addBody(body({ type: 'static', shape: wall }));
  const a = w.addBody(body({ position: { x: -0.09 }, velocity: { x: -100 } }));
  const other = w.addBody(body({ position: { y: 10 }, velocity: { x: 1 } }));
  w.step(0.1);
  expect(a.position.x).toBeCloseTo(-10.09);
  expect(other.position.x).toBeCloseTo(0.1);
});

it('transfers momentum with unequal masses at impact', () => {
  const w = world();
  const material = { friction: 0, restitution: 1 };
  const a = w.addBody(body({ material, velocity: { x: 1000 } }));
  const b = w.addBody(body({ material, mass: 3, position: { x: 1 } }));
  w.step(0.01);
  expect(a.velocity.x).toBeCloseTo(-500);
  expect(b.velocity.x).toBeCloseTo(500);
  expect(a.position.x).toBeCloseTo(-3.8);
  expect(b.position.x).toBeCloseTo(5.6);
});

it('stops the same projectile in playtest and after manifest serialization', async () => {
  const { buildNodeBody } = await import('../src/engine/runtime/nodeFactory');
  const { createObjectBody } = await import('../src/engine/scene/sceneBodies');
  const { parseManifestObjects } = await import('../src/engine/scene/sceneLoader');
  const part = {
    type: 'block' as const, id: 'plate', name: 'Plate', position: zero, rotation: zero,
    scale: { x: 0.05, y: 4, z: 4 }, anchored: true, canCollide: true, color: '#ababab'
  };
  const [published] = parseManifestObjects(JSON.parse(JSON.stringify({ objects: [part] })));
  const positions = [buildNodeBody(part), createObjectBody(published)].map(plate => {
    const w = world();
    w.addBody(plate!);
    const ball = w.addBody(body({ position: { x: -10 }, velocity: { x: 3000 } }));
    w.step(1 / 60);
    expect(ball.position.x).toBeLessThan(-0.1);
    expect(ball.position.x).toBeGreaterThan(-1);
    return ball.position.x;
  });
  expect(positions[0]).toBeCloseTo(positions[1], 6);
});
