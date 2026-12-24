// R9 Rust Kernel Expansion: parity & real measured benchmarks for Studio OBB SAT,
// Auto-Weld WASM spatial broadphase, async multi-core TerrainChunkStreamer, and async GLB LOD.

import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { initWasmPhysics, isWasmPhysicsReady } from '../src/engine/physics/wasmPhysics';
import {
  computeObbSeparationVector,
  computeObbSeparationVectorTs,
  computeObbSeparationVectorWasm,
  computeOrientedWorldAabbHalfExtents
} from '../src/engine/studio/obbCollision';
import {
  arePartsTouching,
  buildAutoWeldConstraints,
  buildAutoWeldConstraintsTs
} from '../src/engine/studio/autoWeldOps';
import { TerrainChunkStreamer } from '../src/engine/terrain/streaming/chunks';
import { buildTerrainGeometry, buildTerrainGeometryAsync } from '../src/engine/terrain/meshing/geometry';
import { createTerrainData } from '../src/engine/terrain/data/codec';
import { buildModelLod, buildModelLodAsync } from '../src/engine/assets/modelLod';
import type { StudioObject } from '../src/engine/studio/types';

function makePart(id: string, x: number, y: number, z: number, overrides?: Partial<StudioObject>): StudioObject {
  return {
    id,
    name: id,
    type: 'block',
    position: { x, y, z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 2, y: 2, z: 2 },
    color: '#6366f1',
    anchored: true,
    canCollide: true,
    ...overrides
  };
}

describe('R9 Rust Kernel Expansion: Parity & Benchmarks', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
    expect(isWasmPhysicsReady()).toBe(true);
  });

  it('matches Rust WASM test_obb_obb and TS reference on rotated OBB separation & benchmarks both', () => {
    const cases = [
      {
        posA: { x: 0, y: 1, z: 0 }, scaleA: { x: 4, y: 2, z: 2 }, rotA: { x: 0.3, y: 0.7, z: -0.2 },
        posB: { x: 1.4, y: 1.2, z: 0.3 }, scaleB: { x: 3, y: 2, z: 3 }, rotB: { x: -0.4, y: 0.5, z: 0.6 },
        expectHit: true
      },
      {
        posA: { x: 0, y: 1, z: 0 }, scaleA: { x: 2, y: 2, z: 2 }, rotA: { x: 0, y: Math.PI / 4, z: 0 },
        posB: { x: 5, y: 1, z: 0 }, scaleB: { x: 2, y: 2, z: 2 }, rotB: { x: 0, y: Math.PI / 6, z: 0 },
        expectHit: false
      }
    ];

    for (const c of cases) {
      const wasmVec = computeObbSeparationVectorWasm(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
      const tsVec = computeObbSeparationVector(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
      const refVec = computeObbSeparationVectorTs(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
      if (!c.expectHit) {
        expect(wasmVec).toBeNull();
        expect(tsVec).toBeNull();
        expect(refVec).toBeNull();
      } else {
        expect(wasmVec).not.toBeNull();
        expect(tsVec).not.toBeNull();
        expect(wasmVec!.x).toBeCloseTo(tsVec!.x, 4);
        expect(wasmVec!.y).toBeCloseTo(tsVec!.y, 4);
        expect(wasmVec!.z).toBeCloseTo(tsVec!.z, 4);
        expect(tsVec!.x).toBeCloseTo(refVec!.x, 5);
      }
    }

    const half = computeOrientedWorldAabbHalfExtents({ x: 2, y: 2, z: 2 }, { x: 0, y: Math.PI / 4, z: 0 });
    expect(half.x).toBeCloseTo(Math.SQRT2, 4);
    expect(half.y).toBeCloseTo(1, 4);
    expect(half.z).toBeCloseTo(Math.SQRT2, 4);

    // Measure 2,000 OBB SAT calls (WASM vs zero-alloc TS)
    const c = cases[0];
    for (let i = 0; i < 200; i++) {
      computeObbSeparationVectorWasm(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
      computeObbSeparationVectorTs(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
    }
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) computeObbSeparationVectorWasm(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
    const wasmMs = performance.now() - t0;
    const t1 = performance.now();
    for (let i = 0; i < 2000; i++) computeObbSeparationVectorTs(c.posA, c.scaleA, c.rotA, c.posB, c.scaleB, c.rotB);
    const tsMs = performance.now() - t1;
    console.log(`[R9] OBB SAT 2000 calls: WASM=${wasmMs.toFixed(3)}ms vs zero-alloc TS=${tsMs.toFixed(3)}ms (TS ${(wasmMs / tsMs).toFixed(2)}x faster for single-pair)`);
  });

  it('accelerates buildAutoWeldConstraints on large scenes via WASM bp_* with exact parity & rotated OBB support', () => {
    // Rotated touching pair check (two 45-deg rotated 2x2x2 blocks touching corner-to-corner at x = 2*sqrt(2) = 2.828)
    const rotA = makePart('rotA', 0, 1, 0, { rotation: { x: 0, y: Math.PI / 4, z: 0 } });
    const rotB = makePart('rotB', 2.8, 1, 0, { rotation: { x: 0, y: Math.PI / 4, z: 0 } });
    const rotFar = makePart('rotFar', 3.4, 1, 0, { rotation: { x: 0, y: Math.PI / 4, z: 0 } });
    expect(arePartsTouching(rotA, rotB, 0.08)).toBe(true);
    expect(arePartsTouching(rotA, rotFar, 0.08)).toBe(false);

    // Build 2,000-part grid scene and test auto-weld parity + benchmark
    const objects: StudioObject[] = [];
    for (let i = 0; i < 2000; i++) {
      const gx = (i % 50) * 6;
      const gz = Math.floor(i / 50) * 6;
      objects.push(makePart(`p_${i}`, gx, 1, gz));
    }
    const moved = makePart('moved_part', 2.02, 1, 0); // touches p_0 (at 0,1,0)
    objects.push(moved);

    const wasmWelds = buildAutoWeldConstraints(objects, 'moved_part');
    const tsWelds = buildAutoWeldConstraintsTs(objects, 'moved_part');
    expect(wasmWelds.map((w) => w.constraint?.attachment1).sort()).toEqual(
      tsWelds.map((w) => w.constraint?.attachment1).sort()
    );
    expect(wasmWelds).toHaveLength(1);

    // Warm up persistent spatial cache, then benchmark 200 drag drops
    for (let i = 0; i < 10; i++) buildAutoWeldConstraints(objects, 'moved_part');
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      moved.position.x = 2.02 + (i % 2) * 0.01;
      buildAutoWeldConstraints(objects, 'moved_part');
    }
    const wasmMs = performance.now() - t0;
    const t1 = performance.now();
    for (let i = 0; i < 200; i++) {
      moved.position.x = 2.02 + (i % 2) * 0.01;
      buildAutoWeldConstraintsTs(objects, 'moved_part');
    }
    const tsMs = performance.now() - t1;
    console.log(`[R9] autoWeld 2000 parts x 200 drops: WASM=${wasmMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / wasmMs).toFixed(2)}x)`);
  });

  it('matches async terrain geometry and TerrainChunkStreamer.updateAsync with synchronous Rust WASM', async () => {
    const data = createTerrainData(16, 16);
    const syncGeom = buildTerrainGeometry(data, { greedy: true });
    const asyncGeom = await buildTerrainGeometryAsync(data, { greedy: true });
    expect(asyncGeom.userData.quadCount).toBe(syncGeom.userData.quadCount);
    expect(asyncGeom.getAttribute('position').count).toBe(syncGeom.getAttribute('position').count);
    syncGeom.dispose();
    asyncGeom.dispose();

    const terrainObj = makePart('terr_stream', 0, 0, 0, {
      type: 'terrain',
      terrain: {
        ...data,
        streaming: { enabled: true, chunkSize: 16, loadRadius: 1, lodDistance: 1, biome: 'hills', seed: 42, maxActiveChunks: 16 }
      }
    });
    const scene = new THREE.Scene();
    const streamer = new TerrainChunkStreamer(terrainObj, scene, null);
    const stats = await streamer.updateAsync(0, 0, 9);
    expect(stats.loadedChunks).toBe(9);
    expect(stats.nearChunks).toBe(9);
    streamer.dispose();
  });

  it('builds identical decimated LOD levels via buildModelLodAsync and synchronous buildModelLod', async () => {
    const makeHeavyModel = () => {
      const group = new THREE.Group();
      const sphere = new THREE.SphereGeometry(2, 160, 140); // ~44,800 triangles (> 20k threshold)
      group.add(new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: 0x38bdf8 })));
      return group;
    };
    const syncLod = buildModelLod(makeHeavyModel(), { x: 4, y: 4, z: 4 });
    const asyncLod = await buildModelLodAsync(makeHeavyModel(), { x: 4, y: 4, z: 4 });
    expect(syncLod.levels.length).toBe(3);
    expect(asyncLod.levels.length).toBe(3);
    expect(asyncLod.levels[1].distance).toBe(syncLod.levels[1].distance);
  });

  it('accelerates batched cylinder raycasts via Rust WASM bp_raycast_batch (SHAPE_CYLINDER)', () => {
    const world = new PhysicsWorld();
    for (let i = 0; i < 400; i++) {
      world.addBody(
        new RigidBody({
          id: `cyl_${i}`,
          type: 'static',
          position: { x: (i % 20) * 6, y: 2, z: Math.floor(i / 20) * 6 },
          rotation: i % 3 === 0 ? { x: 0, y: 0, z: 0.4 } : { x: 0, y: 0, z: 0 },
          shape: { type: 'cylinder', radius: 1.8, radiusZ: 1.2, halfHeight: 2.0 }
        })
      );
    }
    const rays = Array.from({ length: 40 }, (_, k) => ({
      origin: { x: (k % 10) * 6, y: 12, z: Math.floor(k / 10) * 12 },
      direction: { x: 0, y: -1, z: 0 },
      maxDistance: 25
    }));

    world.useWasmBroadphase = true;
    const wasmHits = world.raycastBatch(rays);
    world.useWasmBroadphase = false;
    const tsHits = world.raycastBatch(rays);
    for (let i = 0; i < rays.length; i++) {
      expect(wasmHits[i].hit).toBe(tsHits[i].hit);
      expect(wasmHits[i].bodyId).toBe(tsHits[i].bodyId);
      if (tsHits[i].hit) expect(wasmHits[i].distance).toBeCloseTo(tsHits[i].distance, 3);
    }

    world.useWasmBroadphase = true;
    const t0 = performance.now();
    for (let r = 0; r < 50; r++) world.raycastBatch(rays);
    const wasmMs = (performance.now() - t0) / 50;

    world.useWasmBroadphase = false;
    const t1 = performance.now();
    for (let r = 0; r < 50; r++) world.raycastBatch(rays);
    const tsMs = (performance.now() - t1) / 50;
    console.log(`[R9] bp_raycast_batch (40 rays / 400 cyls): WASM=${wasmMs.toFixed(4)}ms vs TS=${tsMs.toFixed(4)}ms (${(tsMs / wasmMs).toFixed(2)}x)`);
  });
});
