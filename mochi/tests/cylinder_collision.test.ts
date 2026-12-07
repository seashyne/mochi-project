import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CollisionDetector, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { initWasmPhysics, isWasmPhysicsReady } from '../src/engine/physics/wasmPhysics';
import { buildPartRigidBody, createObjectBody } from '../src/engine/scene/sceneBodies';
import { LiveNode } from '../src/engine/runtime/liveNode';
import type { StudioObject } from '../src/engine/studio/types';

function makeObj(overrides: Partial<StudioObject>): StudioObject {
  return {
    id: overrides.id ?? 'obj_1',
    name: overrides.name ?? 'Obj',
    type: overrides.type ?? 'cylinder',
    position: overrides.position ?? { x: 0, y: 0, z: 0 },
    rotation: overrides.rotation ?? { x: 0, y: 0, z: 0 },
    scale: overrides.scale ?? { x: 4, y: 2, z: 4 },
    color: overrides.color ?? '#0ea5e9',
    anchored: overrides.anchored ?? true,
    canCollide: overrides.canCollide ?? true,
    canQuery: overrides.canQuery ?? true,
    visible: overrides.visible ?? true
  };
}

describe('Exact cylinder & SpawnLocation collision and raycast parity', () => {
  beforeAll(async () => {
    const ok = await initWasmPhysics();
    expect(ok).toBe(true);
    expect(isWasmPhysicsReady()).toBe(true);
  });

  it('builds cylinder colliders with exact radius, radiusZ, and halfHeight for spawn and cylinder parts', () => {
    const spawnObj = makeObj({ id: 'spawn_1', type: 'spawn', scale: { x: 20, y: 10, z: 20 } });
    const cylObj = makeObj({ id: 'cyl_1', type: 'cylinder', scale: { x: 10, y: 4, z: 4 } });

    const spawnBody = buildPartRigidBody(spawnObj, 'raw')!;
    const spawnPub = createObjectBody(spawnObj)!;
    const cylBody = buildPartRigidBody(cylObj, 'raw')!;

    expect(spawnBody.shape).toEqual({ type: 'cylinder', radius: 10, radiusZ: 10, halfHeight: 5 });
    expect(spawnPub.shape).toEqual(spawnBody.shape);
    expect(cylBody.shape).toEqual({ type: 'cylinder', radius: 5, radiusZ: 2, halfHeight: 2 });
  });

  it('has zero invisible square corners around a large scaled SpawnLocation', () => {
    const spawnBody = buildPartRigidBody(
      makeObj({ id: 'big_spawn', type: 'spawn', position: { x: 0, y: 5, z: 0 }, scale: { x: 20, y: 10, z: 20 } }),
      'raw'
    )!;
    const player = new RigidBody({
      id: 'player',
      type: 'dynamic',
      position: { x: 8.5, y: 2, z: 8.5 }, // distance = 12.02 > radius(10) + player(0.5), inside square AABB [10, 10]
      shape: { type: 'sphere', radius: 0.5 }
    });

    expect(CollisionDetector.testCollision(player, spawnBody)).toBeNull();
    expect(CollisionDetector.testCollision(spawnBody, player)).toBeNull();

    // Move player right up against the curved rim at 45 degrees (dist = 10.2 < 10.5 -> depth = 0.3)
    const rimDist = 10.2;
    const diag = rimDist / Math.SQRT2;
    player.setPosition(diag, 2, diag);
    const hit = CollisionDetector.testCollision(player, spawnBody);
    expect(hit).not.toBeNull();
    expect(hit!.depth).toBeCloseTo(0.3, 3);
    // Normal points from bodyA (player) toward bodyB (spawn), so inward along (-1, 0, -1)/sqrt(2)
    expect(hit!.normal.x).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(hit!.normal.y).toBeCloseTo(0, 3);
    expect(hit!.normal.z).toBeCloseTo(-Math.SQRT1_2, 3);
  });

  it('respects elliptical XZ radii (scale.x != scale.z) without over-expanding the narrow axis', () => {
    const oval = buildPartRigidBody(
      makeObj({ id: 'oval', type: 'cylinder', position: { x: 0, y: 2, z: 0 }, scale: { x: 10, y: 4, z: 4 } }),
      'raw'
    )!;
    const player = new RigidBody({
      id: 'player',
      type: 'dynamic',
      position: { x: 0, y: 2, z: 3.2 }, // outside Z radius (2 + 0.5 = 2.5), inside old max-radius (5)
      shape: { type: 'sphere', radius: 0.5 }
    });

    expect(CollisionDetector.testCollision(player, oval)).toBeNull();

    // Touching narrow Z rim (z = 2.3 -> depth = 0.2)
    player.setPosition(0, 2, 2.3);
    const zHit = CollisionDetector.testCollision(player, oval);
    expect(zHit).not.toBeNull();
    expect(zHit!.depth).toBeCloseTo(0.2, 3);
    expect(zHit!.normal.z).toBeCloseTo(-1, 3);

    // Touching wide X rim (x = 5.2 -> depth = 0.3)
    player.setPosition(5.2, 2, 0);
    const xHit = CollisionDetector.testCollision(player, oval);
    expect(xHit).not.toBeNull();
    expect(xHit!.depth).toBeCloseTo(0.3, 3);
    expect(xHit!.normal.x).toBeCloseTo(-1, 3);
  });

  it('handles rotated cylinders accurately for narrowphase collision', () => {
    // Tipped 90 deg around Z: local Y (halfHeight=5) lies along world X, local X/Z (radius=1) along world Y/Z.
    const log = buildPartRigidBody(
      makeObj({
        id: 'log',
        type: 'cylinder',
        position: { x: 0, y: 2, z: 0 },
        rotation: { x: 0, y: 0, z: Math.PI / 2 },
        scale: { x: 2, y: 10, z: 2 }
      }),
      'raw'
    )!;
    const player = new RigidBody({
      id: 'player',
      type: 'dynamic',
      position: { x: 4, y: 3.3, z: 0 }, // resting on tipped log along X (log top is y = 2 + 1 = 3, player radius 0.5 -> depth 0.2)
      shape: { type: 'sphere', radius: 0.5 }
    });

    const hit = CollisionDetector.testCollision(player, log);
    expect(hit).not.toBeNull();
    expect(hit!.depth).toBeCloseTo(0.2, 2);
    expect(hit!.normal.y).toBeCloseTo(-1, 2);

    // Outside rotated cylinder above center (y = 5 would hit upright hh=5, must miss tipped radius=1)
    player.setPosition(0, 5, 0);
    expect(CollisionDetector.testCollision(player, log)).toBeNull();
  });

  it('matches TS and Rust WASM raycasts against upright, elliptical, and rotated cylinders', () => {
    const world = new PhysicsWorld();
    const spawn = buildPartRigidBody(
      makeObj({ id: 'spawn_ray', type: 'spawn', position: { x: 0, y: 2, z: 0 }, scale: { x: 10, y: 4, z: 6 } }),
      'raw'
    )!;
    const rotated = buildPartRigidBody(
      makeObj({
        id: 'rot_ray',
        type: 'cylinder',
        position: { x: 20, y: 2, z: 0 },
        rotation: { x: 0, y: 0, z: Math.PI / 2 },
        scale: { x: 2, y: 8, z: 2 }
      }),
      'raw'
    )!;
    world.addBody(spawn);
    world.addBody(rotated);

    const queries = [
      // Downward onto elliptical top cap center -> hits at y = 4 (dist = 6)
      { o: { x: 0, y: 10, z: 0 }, d: { x: 0, y: -1, z: 0 }, expectHit: true, id: 'spawn_ray', dist: 6, ny: 1 },
      // Downward in bounding-box corner outside ellipse (x=4.5, z=2.5 -> (4.5/5)^2 + (2.5/3)^2 = 1.50 > 1) -> MISS
      { o: { x: 4.5, y: 10, z: 2.5 }, d: { x: 0, y: -1, z: 0 }, expectHit: false, id: null, dist: 20, ny: 1 },
      // Sideways ray toward curved wall along +X -> hits at x = -5 (dist = 5)
      { o: { x: -10, y: 2, z: 0 }, d: { x: 1, y: 0, z: 0 }, expectHit: true, id: 'spawn_ray', dist: 5, ny: 0 },
      // Downward onto rotated cylinder at x=23 (inside hh=4 along world X, top at y=3 -> dist=7)
      { o: { x: 23, y: 10, z: 0 }, d: { x: 0, y: -1, z: 0 }, expectHit: true, id: 'rot_ray', dist: 7, ny: 1 },
      // Downward beside rotated cylinder at z=1.5 (outside radius=1) -> MISS
      { o: { x: 20, y: 10, z: 1.5 }, d: { x: 0, y: -1, z: 0 }, expectHit: false, id: null, dist: 20, ny: 1 }
    ];

    for (const q of queries) {
      world.useWasmBroadphase = false;
      const tsHit = world.raycast(q.o, q.d, 20);
      world.useWasmBroadphase = true;
      const wasmHit = world.raycast(q.o, q.d, 20);

      expect(tsHit.hit).toBe(q.expectHit);
      expect(wasmHit.hit).toBe(q.expectHit);
      expect(tsHit.bodyId).toBe(q.id);
      expect(wasmHit.bodyId).toBe(q.id);
      if (q.expectHit) {
        expect(tsHit.distance).toBeCloseTo(q.dist, 3);
        expect(wasmHit.distance).toBeCloseTo(tsHit.distance, 3);
        expect(tsHit.normal.y).toBeCloseTo(q.ny, 3);
        expect(wasmHit.normal.y).toBeCloseTo(tsHit.normal.y, 3);
      }
    }
  });

  it('supports standing on top of a cylinder and sliding against its curved side in PhysicsWorld.step', () => {
    const world = new PhysicsWorld({ x: 0, y: -18, z: 0 });
    const cyl = buildPartRigidBody(
      makeObj({ id: 'drum', type: 'cylinder', position: { x: 0, y: 2, z: 0 }, scale: { x: 8, y: 4, z: 8 } }),
      'raw'
    )!;
    const player = new RigidBody({
      id: 'player',
      type: 'dynamic',
      position: { x: 0, y: 5.5, z: 0 },
      shape: { type: 'sphere', radius: 0.5 },
      material: { friction: 0.35, restitution: 0 }
    });
    world.addBody(cyl);
    world.addBody(player);

    for (let i = 0; i < 60; i++) world.step(1 / 60);
    // Cylinder top is at y = 4.0, player radius = 0.5 -> player center settles around y = 4.5
    expect(player.position.y).toBeGreaterThan(4.45);
    expect(player.position.y).toBeLessThan(4.55);
  });

  it('resizes the physics collider when LiveNode.setScale is called at runtime', () => {
    const def = makeObj({ id: 'dyn_cyl', type: 'cylinder', scale: { x: 2, y: 2, z: 2 } });
    const body = buildPartRigidBody(def, 'raw')!;
    const node = new LiveNode(def, new THREE.Object3D(), body);

    node.setScale(12, 6, 8);
    expect(body.shape).toEqual({ type: 'cylinder', radius: 6, radiusZ: 4, halfHeight: 3 });
    expect(body.getAABB().max.x).toBeCloseTo(6, 3);
    expect(body.getAABB().max.z).toBeCloseTo(4, 3);
  });
});
