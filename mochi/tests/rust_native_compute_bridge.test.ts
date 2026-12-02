// Verifies async native Tauri multi-core Rust compute bridges (Rayon terrain chunks,
// parallel chunk batches, and off-thread LOD mesh simplification) + web WASM fallback.

import { describe, it, expect, beforeAll } from 'vitest';
import { initWasmPhysics } from '../src/engine/physics/wasmPhysics';
import { simplifyMeshAsync } from '../src/engine/assets/meshSimplification';
import {
  generateStreamChunkData,
  generateStreamChunkDataAsync,
  generateStreamChunksBatchAsync
} from '../src/engine/studio/terrainStreamingNoise';
import { DEFAULT_TERRAIN_STREAMING } from '../src/engine/studio/terrainStreamingTypes';

function buildGrid(side: number): { positions: Float32Array; indices: Uint32Array } {
  const positions = new Float32Array(side * side * 3);
  for (let z = 0; z < side; z += 1) {
    for (let x = 0; x < side; x += 1) {
      const i = (z * side + x) * 3;
      positions[i] = x * 0.25;
      positions[i + 1] = Math.sin(x * 0.2) * Math.cos(z * 0.2) * 0.5;
      positions[i + 2] = z * 0.25;
    }
  }
  const indices = new Uint32Array((side - 1) * (side - 1) * 6);
  let k = 0;
  for (let z = 0; z < side - 1; z += 1) {
    for (let x = 0; x < side - 1; x += 1) {
      const i0 = z * side + x;
      indices[k++] = i0; indices[k++] = i0 + side; indices[k++] = i0 + 1;
      indices[k++] = i0 + 1; indices[k++] = i0 + side; indices[k++] = i0 + side + 1;
    }
  }
  return { positions, indices };
}

describe('Native Tauri Multi-Core Rust Compute Bridges', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
  });

  it('falls back cleanly to Rust WASM on pure web', async () => {
    const cfg = { ...DEFAULT_TERRAIN_STREAMING, chunkSize: 16, biome: 'mountains' as const, seed: 7 };
    const syncChunk = generateStreamChunkData(cfg, 1, -1, 2, 2, 2, 1);
    const asyncChunk = await generateStreamChunkDataAsync(cfg, 1, -1, 2, 2, 2, 1);
    expect(asyncChunk).toEqual(syncChunk);

    const batch = await generateStreamChunksBatchAsync(
      cfg,
      [{ cx: 1, cz: -1, lodStep: 1 }, { cx: 2, cz: 0, lodStep: 2 }],
      2, 2, 2
    );
    expect(batch).toHaveLength(2);
    expect(batch[0]).toEqual(syncChunk);

    const { positions, indices } = buildGrid(16);
    const mesh = await simplifyMeshAsync({
      positions, indices, vertexCount: positions.length / 3, indexCount: indices.length, cellSize: 0.5
    });
    expect(mesh.vertexCount).toBeGreaterThan(0);
    expect(mesh.indexCount).toBeGreaterThan(0);
  });

  it('dispatches to Rayon native Tauri IPC commands when __TAURI_INTERNALS__ is present', async () => {
    const cfg = { ...DEFAULT_TERRAIN_STREAMING, chunkSize: 16, biome: 'hills' as const, seed: 3 };
    const calls: string[] = [];
    const origWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      __TAURI_INTERNALS__: {
        invoke: async (cmd: string) => {
          calls.push(cmd);
          if (cmd === 'mochi_generate_terrain_chunk') {
            return { heights: new Array(256).fill(3), materials: new Array(256).fill(0) };
          }
          if (cmd === 'mochi_generate_terrain_chunks_batch') {
            return [
              { heights: new Array(256).fill(3), materials: new Array(256).fill(0) },
              { heights: new Array(64).fill(2), materials: new Array(64).fill(1) }
            ];
          }
          if (cmd === 'mochi_simplify_mesh') {
            return {
              positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
              indices: [0, 1, 2],
              sources: [0, 1, 2],
              vertexCount: 3,
              indexCount: 3
            };
          }
          return null;
        }
      }
    };
    try {
      await generateStreamChunkDataAsync(cfg, 0, 0, 2, 2, 0, 1);
      await generateStreamChunksBatchAsync(
        cfg,
        [{ cx: 0, cz: 0, lodStep: 1 }, { cx: 1, cz: 0, lodStep: 2 }],
        2, 2, 0
      );
      const large = buildGrid(30); // 5,046 indices >= 3,000 threshold
      const nativeMesh = await simplifyMeshAsync({
        positions: large.positions,
        indices: large.indices,
        vertexCount: large.positions.length / 3,
        indexCount: large.indices.length,
        cellSize: 0.5
      });
      expect(nativeMesh.vertexCount).toBe(3);
      expect(calls).toEqual([
        'mochi_generate_terrain_chunk',
        'mochi_generate_terrain_chunks_batch',
        'mochi_simplify_mesh'
      ]);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });
});
