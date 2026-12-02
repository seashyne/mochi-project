// Parity and measured benchmark suite for Rust-accelerated Part Builder systems:
// 1. Zero-byte WASM persistent spatial broadphase for large-scene Surface Drag Collisions
// 2. Hybrid Rust-Native / TypeScript CSG Boolean dispatcher & world triangle extractor

import { beforeAll, describe, expect, it } from 'vitest';
import { initWasmPhysics, getWasmKernel } from '../src/engine/physics/wasmPhysics';
import {
  resolveCollisionSeparation,
  resolveCollisionSeparationTs
} from '../src/engine/studio/surfaceDrag';
import { StudioDragSpatialCache } from '../src/engine/studio/surfaceDragBroadphase';
import {
  buildCsgOperationObjectAsync,
  extractWorldTriangleBuffers
} from '../src/engine/studio/csgNativeBridge';
import type { StudioObject } from '../src/engine/studio/types';
import { part } from './shellFixtures';

function buildGridScene(count: number): StudioObject[] {
  const out: StudioObject[] = [];
  const side = Math.ceil(Math.sqrt(count));
  for (let i = 0; i < count; i++) {
    const gx = i % side;
    const gz = Math.floor(i / side);
    out.push(
      part({
        id: `grid_${i}`,
        name: `Block_${i}`,
        position: { x: gx * 4, y: 1, z: gz * 4 },
        scale: { x: 2, y: 2, z: 2 }
      })
    );
  }
  return out;
}

describe('Rust-Accelerated Studio Part Systems', () => {
  beforeAll(async () => {
    await initWasmPhysics();
  });

  it('WASM persistent broadphase matches TS collision separation bit-for-bit on 2,000 parts and beats linear scan', () => {
    expect(getWasmKernel()).not.toBeNull();
    const obstacles = buildGridScene(2000);
    const draggedScale = { x: 2, y: 2, z: 2 };

    // Verify exact parity across 25 overlapping and non-overlapping probe points
    for (let i = 0; i < 25; i++) {
      const target = obstacles[i * 40];
      const probe = {
        x: target.position.x + (i % 3 === 0 ? 0.35 : 0),
        y: target.position.y + 1.15,
        z: target.position.z - (i % 2 === 0 ? 0.25 : 0)
      };
      const wasmRes = resolveCollisionSeparation(probe, draggedScale, obstacles);
      const tsRes = resolveCollisionSeparationTs(probe, draggedScale, obstacles);
      expect(wasmRes).toEqual(tsRes);
    }

    // Warm up cache so static upload is amortized as in real 60 Hz drag strokes
    const cache = new StudioDragSpatialCache(8);
    cache.queryNearbyObstacles({ x: 0, y: 2, z: 0 }, draggedScale, obstacles, 1.5);

    const probes = Array.from({ length: 200 }, (_, k) => ({
      x: (k % 40) * 4 + 0.3,
      y: 2.1,
      z: Math.floor(k / 40) * 4 + 0.2
    }));

    const t0 = performance.now();
    for (const p of probes) {
      const nearby = cache.queryNearbyObstacles(p, draggedScale, obstacles, 1.5) ?? obstacles;
      resolveCollisionSeparationTs(p, draggedScale, nearby);
    }
    const wasmMs = performance.now() - t0;

    const t1 = performance.now();
    for (const p of probes) {
      resolveCollisionSeparationTs(p, draggedScale, obstacles);
    }
    const tsMs = performance.now() - t1;

    cache.dispose();
    const ratio = tsMs / Math.max(wasmMs, 1e-4);
    console.log(
      `[PART-DRAG] resolveCollisionSeparation (2000 parts x 200 moves): WASM-bp=${wasmMs.toFixed(3)}ms vs TS-scan=${tsMs.toFixed(3)}ms (${ratio.toFixed(2)}x)`
    );
    expect(wasmMs).toBeLessThan(tsMs);
  });

  it('extracts world triangle buffers and executes hybrid CSG dispatcher cleanly on Web', async () => {
    const wall = part({ id: 'w', name: 'Wall', position: { x: 0, y: 2, z: 0 }, scale: { x: 6, y: 4, z: 1 } });
    const cutter = part({ id: 'c', name: 'Window', type: 'sphere', position: { x: 0, y: 2, z: 0 }, scale: { x: 2, y: 2, z: 2 } });

    const wallBuf = extractWorldTriangleBuffers(wall);
    const cutterBuf = extractWorldTriangleBuffers(cutter);
    expect(wallBuf.positions.length).toBe(36 * 3);
    expect(wallBuf.normals.length).toBe(wallBuf.positions.length);
    expect(cutterBuf.positions.length).toBeGreaterThan(300);

    const t0 = performance.now();
    const res = await buildCsgOperationObjectAsync([wall, cutter], 'subtract');
    const tsMs = performance.now() - t0;
    expect(res).not.toBeNull();
    expect(res!.backend).toBe('ts');
    expect(res!.object.csgMesh?.op).toBe('subtract');
    console.log(`[CSG-TS] wall minus sphere subtract: ${tsMs.toFixed(3)}ms (${(res!.object.csgMesh!.positions.length / 9).toFixed(0)} tris)`);
  });
});
