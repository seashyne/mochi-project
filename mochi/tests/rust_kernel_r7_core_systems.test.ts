// Parity and measured performance suite for R7 Rust core engine systems:
// 1. Open-world procedural terrain chunk generator (8 biomes, 3-octave fBM)
// 2. Radial terrain brush sculptor (all 8 tools including smooth & cave)
// 3. Generation-stamped Grid A* pathfinder (256x256 maze)
// 4. Batch SoA keyframe + cubic-bezier animation sampler
// 5. Batch SoA frustum + distance LOD classifier

import { beforeAll, describe, expect, it } from 'vitest';
import { initWasmPhysics, getWasmKernel } from '../src/engine/physics/wasmPhysics';
import {
  generateStreamChunkData,
  generateStreamChunkDataTypeScript,
  evaluateWorldCell
} from '../src/engine/studio/terrainStreamingNoise';
import { generateTerrainChunkWasm } from '../src/engine/studio/terrainWasmOps';
import {
  applyTerrainBrush,
  applyTerrainBrushTypeScript
} from '../src/engine/studio/terrainEdit';
import { createTerrainData } from '../src/engine/studio/terrainCodec';
import {
  DEFAULT_TERRAIN_STREAMING,
  TERRAIN_TOOLS,
  type TerrainBiomeId,
  type TerrainBrush
} from '../src/engine/studio/advancedTypes';
import { NavGrid } from '../src/engine/navigation/navGrid';
import { findPath, findPathTypeScript, pathCost } from '../src/engine/navigation/astar';
import { findPathWasm } from '../src/engine/navigation/wasmAstar';
import {
  ANIM_EASE_BEZIER,
  ANIM_EASE_LINEAR,
  ANIM_EASE_STEP,
  sampleAnimationBatch,
  sampleAnimationBatchTypeScript,
  type FlatAnimationBatch
} from '../src/engine/animation/wasmSampling';
import {
  cullAndLodBatch,
  cullAndLodBatchTypeScript
} from '../src/engine/scene/wasmCulling';

const ALL_BIOMES: TerrainBiomeId[] = [
  'hills', 'flat', 'island', 'river', 'lake', 'mountains', 'dunes', 'cavern'
];

function benchMs(fn: () => void, iterations: number): number {
  for (let i = 0; i < Math.min(iterations, 20); i += 1) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i += 1) fn();
  return (performance.now() - start) / iterations;
}

beforeAll(async () => {
  expect(await initWasmPhysics()).toBe(true);
  const k = getWasmKernel()!;
  expect(typeof k.generate_terrain_chunk).toBe('function');
  expect(typeof k.apply_terrain_brush).toBe('function');
  expect(typeof k.astar_find_path).toBe('function');
  expect(typeof k.sample_animation_batch).toBe('function');
  expect(typeof k.cull_and_lod_batch).toBe('function');
});

describe('R7 Rust Core Engine Systems: Parity & Benchmarks', () => {
  it('generate_terrain_chunk matches TypeScript bit-for-bit across all 8 biomes and beats TS speed', () => {
    for (const biome of ALL_BIOMES) {
      const cfg = { ...DEFAULT_TERRAIN_STREAMING, biome, seed: 4242, chunkSize: 32 };
      const wasmData = generateStreamChunkData(cfg, -2, 3, 2, 1, 2, 1);
      const tsData = generateStreamChunkDataTypeScript(cfg, -2, 3, 2, 1, 2, 1);
      expect(wasmData.heights).toBe(tsData.heights);
      expect(wasmData.materials).toBe(tsData.materials);
    }

    const rustMs = benchMs(() => { generateTerrainChunkWasm(64, -64, 64, 1, 'mountains', 1337, 2); }, 100);
    const tsMs = benchMs(() => {
      const h = new Uint8Array(64 * 64);
      const m = new Uint8Array(64 * 64);
      for (let z = 0; z < 64; z += 1) {
        for (let x = 0; x < 64; x += 1) {
          const c = evaluateWorldCell(64 + x, -64 + z, 'mountains', 1337, 2);
          h[z * 64 + x] = c.height;
          m[z * 64 + x] = c.material;
        }
      }
    }, 100);
    console.log(`[R7] generate_terrain_chunk pure (64x64): Rust=${rustMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / rustMs).toFixed(2)}x)`);
    expect(rustMs).toBeLessThan(tsMs);
  });

  it('apply_terrain_brush matches TypeScript bit-for-bit across all 8 brush tools', () => {
    const base = createTerrainData(32, 32);
    for (const tool of TERRAIN_TOOLS) {
      const brush: TerrainBrush = {
        tool,
        radius: 6,
        strength: 2.5,
        material: tool === 'paint' ? 'snow' : 'rock',
        flattenHeight: 7
      };
      const wasmOut = applyTerrainBrush(base, 14, 16, brush);
      const tsOut = applyTerrainBrushTypeScript(base, 14, 16, brush);
      expect(wasmOut.heights).toBe(tsOut.heights);
      expect(wasmOut.materials).toBe(tsOut.materials);
      expect(wasmOut.caveFloors).toBe(tsOut.caveFloors);
      expect(wasmOut.caveCeilings).toBe(tsOut.caveCeilings);
    }

    const large = createTerrainData(64, 64);
    const smoothBrush: TerrainBrush = { tool: 'smooth', radius: 14, strength: 3, material: 'grass', flattenHeight: 4 };
    const rustMs = benchMs(() => { applyTerrainBrush(large, 32, 32, smoothBrush); }, 80);
    const tsMs = benchMs(() => { applyTerrainBrushTypeScript(large, 32, 32, smoothBrush); }, 80);
    console.log(`[R7] apply_terrain_brush smooth (64x64 r=14): Rust=${rustMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / rustMs).toFixed(2)}x)`);
  });

  it('astar_find_path achieves optimal cost parity on 256x256 maze and beats TS speed', () => {
    const size = 256;
    const blocked = new Uint8Array(size * size);
    // Serpentine obstacle walls forcing a long winding path
    for (let wall = 0; wall < 6; wall += 1) {
      const x = 32 + wall * 34;
      const gapStart = wall % 2 === 0 ? 220 : 12;
      for (let y = 0; y < size; y += 1) {
        if (y >= gapStart && y < gapStart + 18) continue;
        blocked[y * size + x] = 1;
      }
    }
    const grid = new NavGrid({ width: size, height: size, cellSize: 1, blocked });
    const start = { x: 4, y: 4 };
    const goal = { x: 250, y: 250 };

    const wasmPath = findPathWasm(grid, start, goal)!;
    const tsPath = findPathTypeScript(grid, start, goal)!;
    expect(wasmPath).not.toBeNull();
    expect(tsPath).not.toBeNull();
    expect(wasmPath[0]).toEqual(start);
    expect(wasmPath[wasmPath.length - 1]).toEqual(goal);
    expect(Math.abs(pathCost(wasmPath) - pathCost(tsPath))).toBeLessThan(1e-2);
    for (const pt of wasmPath) expect(grid.isWalkable(pt.x, pt.y)).toBe(true);

    // Unreachable wall test
    for (let y = 0; y < size; y += 1) blocked[y * size + 240] = 1;
    const sealed = new NavGrid({ width: size, height: size, cellSize: 1, blocked });
    expect(findPath(sealed, start, goal)).toBeNull();

    const rustMs = benchMs(() => { findPathWasm(grid, start, goal); }, 40);
    const tsMs = benchMs(() => { findPathTypeScript(grid, start, goal); }, 40);
    console.log(`[R7] astar_find_path (256x256 maze): Rust=${rustMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / rustMs).toFixed(2)}x)`);
    expect(rustMs).toBeLessThan(tsMs);
  });

  it('sample_animation_batch matches TypeScript across linear, step, and cubic-bezier tracks', () => {
    const trackCount = 512;
    const keysPerTrack = 8;
    const totalKeys = trackCount * keysPerTrack;
    const batch: FlatAnimationBatch = {
      times: new Float32Array(totalKeys),
      valuesXyz: new Float32Array(totalKeys * 3),
      easings: new Uint8Array(totalKeys),
      beziers4f: new Float32Array(totalKeys * 4),
      trackOffsets: new Uint32Array(trackCount),
      trackCounts: new Uint32Array(trackCount),
      evalTimes: new Float32Array(trackCount)
    };
    for (let ti = 0; ti < trackCount; ti += 1) {
      batch.trackOffsets[ti] = ti * keysPerTrack;
      batch.trackCounts[ti] = keysPerTrack;
      batch.evalTimes[ti] = ((ti * 0.37) % 6.8) + 0.1;
      for (let k = 0; k < keysPerTrack; k += 1) {
        const idx = ti * keysPerTrack + k;
        batch.times[idx] = k;
        batch.valuesXyz[idx * 3] = Math.sin(idx * 0.3) * 10;
        batch.valuesXyz[idx * 3 + 1] = Math.cos(idx * 0.2) * 5;
        batch.valuesXyz[idx * 3 + 2] = k * 0.5;
        batch.easings[idx] = k % 3 === 0 ? ANIM_EASE_BEZIER : k % 3 === 1 ? ANIM_EASE_LINEAR : ANIM_EASE_STEP;
        batch.beziers4f.set([0.25, 0.1, 0.25, 1.0], idx * 4);
      }
    }

    const rustOut = sampleAnimationBatch(batch);
    const tsOut = sampleAnimationBatchTypeScript(batch);
    for (let i = 0; i < rustOut.length; i += 1) {
      expect(Math.abs(rustOut[i] - tsOut[i])).toBeLessThan(1e-4);
    }

    const rustMs = benchMs(() => { sampleAnimationBatch(batch, rustOut); }, 200);
    const tsMs = benchMs(() => { sampleAnimationBatchTypeScript(batch, tsOut); }, 200);
    console.log(`[R7] sample_animation_batch (512 tracks x 8 keys): Rust=${rustMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / rustMs).toFixed(2)}x)`);
  });

  it('cull_and_lod_batch matches TypeScript byte-for-byte on 2000 objects with 6 frustum planes', () => {
    const count = 2000;
    const spheres = new Float32Array(count * 5);
    for (let i = 0; i < count; i += 1) {
      const base = i * 5;
      spheres[base] = ((i * 73) % 400) - 200;
      spheres[base + 1] = ((i * 29) % 40) - 10;
      spheres[base + 2] = -((i * 53) % 360) + 20;
      spheres[base + 3] = 2.5;
      spheres[base + 4] = 280;
    }
    const frustumPlanes = new Float32Array([
      1, 0, 0, 150,
      -1, 0, 0, 150,
      0, 1, 0, 80,
      0, -1, 0, 80,
      0, 0, -1, 0,
      0, 0, 1, 350
    ]);
    const input = { spheres, frustumPlanes, camX: 0, camY: 5, camZ: 0, lod0Dist: 60, lod1Dist: 160 };
    const rustRes = cullAndLodBatch(input);
    const tsRes = cullAndLodBatchTypeScript(input);
    expect(rustRes.visibleCount).toBe(tsRes.visibleCount);
    expect(rustRes.status).toEqual(tsRes.status);

    const rustMs = benchMs(() => { cullAndLodBatch(input, rustRes.status); }, 400);
    const tsMs = benchMs(() => { cullAndLodBatchTypeScript(input, tsRes.status); }, 400);
    console.log(`[R7] cull_and_lod_batch (2000 objects + 6 planes): Rust=${rustMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / rustMs).toFixed(2)}x)`);
  });
});
