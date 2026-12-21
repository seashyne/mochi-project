import { beforeAll, expect, it } from 'vitest';
import { RigidBody, initWasmPhysics, type ColliderShape } from '../src/engine/physics';
import { convexCast, castTs } from '../src/engine/physics/convexCast';

const shapes: ColliderShape[] = [
  { type: 'sphere', radius: 0.1 },
  { type: 'box', halfExtents: { x: 0.1, y: 0.3, z: 0.2 } },
  { type: 'cylinder', radius: 0.1, halfHeight: 0.2, radiusZ: 0.2 }
];
beforeAll(async () => {
  expect(await initWasmPhysics()).toBe(true);
});

for (const shape of shapes) {
  it(`retains ${shape.type} contact away from a plate's centre`, () => {
    const wall = new RigidBody({
      type: 'static', position: { x: 2 }, shape: { type: 'box', halfExtents: { x: 0.005, y: 5, z: 1 } }
    });
    const mover = new RigidBody({ shape });
    for (const y of [3, -1.7, 0.002, 4.52]) for (const z of [0, 0.45, -0.66]) {
      for (const gap of [0, 1e-9, 1e-5]) {
        mover.setPosition(1.895 - gap, y, z);
        for (const cast of [castTs, convexCast]) {
          mover.setVelocity(7.105, 0, 0);
          const hit = cast(mover, wall, 1);
          expect(hit?.time, `${cast.name} at y=${y}, z=${z}, gap=${gap}`).toBeCloseTo(gap / 7.105, 6);
          expect(hit?.normal.x).toBeCloseTo(1, 5);
          expect(cast(wall, mover, 1)?.normal.x).toBeCloseTo(-1, 5);
          mover.setVelocity(-1, 0, 0);
          expect(cast(mover, wall, 1)).toBeNull();
        }
      }
    }
  });
}

it('distinguishes approaching and separating motion on an inclined plate', () => {
  const angle = 0.55;
  const c = Math.cos(angle), s = Math.sin(angle);
  const wall = new RigidBody({
    type: 'static', rotation: { z: angle }, shape: { type: 'box', halfExtents: { x: 0.005, y: 5, z: 1 } }
  });
  const mover = new RigidBody({
    shape: shapes[0], position: { x: -0.105 * c - 3 * s, y: -0.105 * s + 3 * c, z: 0.42 }
  });
  for (const cast of [castTs, convexCast]) {
    mover.setVelocity(c, s, 0);
    const hit = cast(mover, wall, 1);
    expect(hit?.time).toBeCloseTo(0, 6);
    expect(hit?.normal.x).toBeCloseTo(c, 5);
    expect(hit?.normal.y).toBeCloseTo(s, 5);
    mover.setVelocity(-c, -s, 0);
    expect(cast(mover, wall, 1)).toBeNull();
  }
});

it('benchmarks flush starts in the reference and the packed kernel', () => {
  const wall = new RigidBody({
    type: 'static', position: { x: 2 }, shape: { type: 'box', halfExtents: { x: 0.005, y: 5, z: 1 } }
  });
  const mover = new RigidBody({ shape: shapes[0], position: { x: 1.895, y: 3 }, velocity: { x: 7.105 } });
  for (const cast of [castTs, convexCast]) {
    for (let i = 0; i < 500; i++) cast(mover, wall, 1);
    const samples: number[] = [];
    for (let sample = 0; sample < 5; sample++) {
      let hits = 0;
      const start = performance.now();
      for (let i = 0; i < 10000; i++) if (cast(mover, wall, 1)?.time === 0) hits++;
      samples.push(performance.now() - start);
      expect(hits).toBe(10000);
    }
    console.info(cast.name, samples.sort((a, b) => a - b)[2], 'ms per 10000 flush starts');
  }
});
