// Continuous world-space cell evaluator & chunk height/material generator
// shared by TerrainChunkStreamer so chunk borders stay seamless without tearing.

import {
  TERRAIN_MATERIALS,
  TERRAIN_MAX_HEIGHT,
  type TerrainBiomeId,
  type TerrainData,
  type TerrainMaterialId
} from './advancedTypes';
import { encodeTerrainGrid } from './terrainCodec';
import type { TerrainStreamingConfig } from './terrainStreamingTypes';
import { BIOME_TO_CODE, generateTerrainChunkWasm } from './terrainWasmOps';
import { isTauri } from '../../native/tauriBridge';
import {
  generateTerrainChunkNative,
  generateTerrainChunksBatchNative
} from '../../native/tauriComputeBridge';

function hash2d(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2d(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2d(ix, iz, seed);
  const b = hash2d(ix + 1, iz, seed);
  const c = hash2d(ix, iz + 1, seed);
  const d = hash2d(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2d(x: number, z: number, seed: number): number {
  return (
    smoothNoise2d(x * 0.06, z * 0.06, seed) * 0.6 +
    smoothNoise2d(x * 0.14, z * 0.14, seed + 19) * 0.28 +
    smoothNoise2d(x * 0.3, z * 0.3, seed + 73) * 0.12
  );
}

const MAT_INDEX = new Map<TerrainMaterialId, number>(TERRAIN_MATERIALS.map((id, i) => [id, i]));
const matId = (name: TerrainMaterialId): number => MAT_INDEX.get(name) ?? 0;

/** Continuous world-space cell evaluator so adjacent chunk boundaries never tear. */
export function evaluateWorldCell(
  wx: number,
  wz: number,
  biome: TerrainBiomeId,
  seed: number,
  waterLevel: number
): { height: number; material: number } {
  const n = fbm2d(wx, wz, seed);
  const detail = smoothNoise2d(wx * 0.22, wz * 0.22, seed + 307);
  let h = 3;
  let mat = matId('grass');

  if (biome === 'flat') {
    h = 2;
    mat = matId('grass');
  } else if (biome === 'mountains') {
    h = Math.round(2 + n * n * 20 + detail * 3);
    mat = h >= 13 ? matId('snow') : h >= 8 ? matId('rock') : matId('grass');
  } else if (biome === 'dunes') {
    const ridge = Math.abs(Math.sin((wx * 0.14 + wz * 0.07) + n * 2.5));
    h = Math.round(2 + ridge * 6 + detail * 2);
    mat = matId('sand');
  } else if (biome === 'river') {
    const riverCenter = Math.sin(wz * 0.08 + seed * 0.1) * 8;
    const dist = Math.abs(wx - riverCenter);
    if (dist < 3.5) {
      h = 1;
      mat = matId('sand');
    } else if (dist < 5.2) {
      h = 2;
      mat = matId('mud');
    } else {
      h = Math.round(3 + n * 6);
      mat = matId('grass');
    }
  } else if (biome === 'lake' || biome === 'island') {
    const wave = smoothNoise2d(wx * 0.045, wz * 0.045, seed + 11);
    const basin = biome === 'island' ? 1 - wave : wave;
    h = basin < 0.42 ? 1 : Math.round(2 + (basin - 0.35) * 14);
    mat = h <= 2 ? matId('sand') : h >= 9 ? matId('rock') : matId('grass');
  } else if (biome === 'cavern') {
    h = Math.round(4 + n * 10);
    mat = h > 10 ? matId('basalt') : matId('rock');
  } else {
    h = Math.round(2 + n * 9 + detail * 2);
    mat = h >= 9 ? matId('rock') : h <= 2 ? matId('dirt') : matId('grass');
  }

  const clamped = Math.max(1, Math.min(TERRAIN_MAX_HEIGHT, h));
  if (waterLevel > 0 && clamped <= waterLevel) {
    mat = matId('sand');
  }
  return { height: clamped, material: mat };
}

/** TypeScript reference generator for a single streamed chunk (fallback & parity oracle). */
export function generateStreamChunkDataTypeScript(
  config: TerrainStreamingConfig,
  cx: number,
  cz: number,
  cellSize: number,
  voxelHeight: number,
  waterLevel: number,
  lodStep: 1 | 2 = 1
): TerrainData {
  const step = lodStep;
  const cells = Math.max(4, Math.floor(config.chunkSize / step));
  const effCellSize = cellSize * step;
  const heights = new Uint8Array(cells * cells);
  const materials = new Uint8Array(cells * cells);
  const startX = cx * config.chunkSize;
  const startZ = cz * config.chunkSize;

  for (let lz = 0; lz < cells; lz++) {
    const wz = startZ + lz * step;
    for (let lx = 0; lx < cells; lx++) {
      const wx = startX + lx * step;
      const cell = evaluateWorldCell(wx, wz, config.biome, config.seed, waterLevel);
      const idx = lz * cells + lx;
      heights[idx] = cell.height;
      materials[idx] = cell.material;
    }
  }

  return encodeTerrainGrid({
    width: cells,
    depth: cells,
    cellSize: effCellSize,
    voxelHeight,
    heights,
    materials,
    waterLevel
  });
}

/** Generates a single chunk's TerrainData via Rust/WASM kernel with TypeScript fallback. */
export function generateStreamChunkData(
  config: TerrainStreamingConfig,
  cx: number,
  cz: number,
  cellSize: number,
  voxelHeight: number,
  waterLevel: number,
  lodStep: 1 | 2 = 1
): TerrainData {
  const step = lodStep;
  const cells = Math.max(4, Math.floor(config.chunkSize / step));
  const effCellSize = cellSize * step;
  const startX = cx * config.chunkSize;
  const startZ = cz * config.chunkSize;

  const wasm = generateTerrainChunkWasm(
    startX,
    startZ,
    cells,
    step,
    config.biome,
    config.seed,
    waterLevel
  );
  if (wasm) {
    return encodeTerrainGrid({
      width: cells,
      depth: cells,
      cellSize: effCellSize,
      voxelHeight,
      heights: wasm.heights,
      materials: wasm.materials,
      waterLevel
    });
  }

  return generateStreamChunkDataTypeScript(
    config,
    cx,
    cz,
    cellSize,
    voxelHeight,
    waterLevel,
    lodStep
  );
}

/**
 * Asynchronous single-chunk generator: uses Rayon multi-core native Rust on Desktop
 * and falls back cleanly to WASM/TS on web.
 */
export async function generateStreamChunkDataAsync(
  config: TerrainStreamingConfig,
  cx: number,
  cz: number,
  cellSize: number,
  voxelHeight: number,
  waterLevel: number,
  lodStep: 1 | 2 = 1
): Promise<TerrainData> {
  const step = lodStep;
  const cells = Math.max(4, Math.floor(config.chunkSize / step));
  if (isTauri()) {
    try {
      const native = await generateTerrainChunkNative({
        startX: cx * config.chunkSize,
        startZ: cz * config.chunkSize,
        cells,
        step,
        biome: BIOME_TO_CODE[config.biome] ?? 0,
        seed: config.seed | 0,
        waterLevel
      });
      if (native && native.heights.length === cells * cells) {
        return encodeTerrainGrid({
          width: cells,
          depth: cells,
          cellSize: cellSize * step,
          voxelHeight,
          heights: native.heights,
          materials: native.materials,
          waterLevel
        });
      }
    } catch {
      // Fall back to in-process WASM/TS generator.
    }
  }
  return generateStreamChunkData(config, cx, cz, cellSize, voxelHeight, waterLevel, lodStep);
}

/**
 * Generates a batch of open-world chunks in parallel across CPU cores (Rayon on Desktop)
 * or sequentially via WASM on web.
 */
export async function generateStreamChunksBatchAsync(
  config: TerrainStreamingConfig,
  coords: ReadonlyArray<{ cx: number; cz: number; lodStep?: 1 | 2 }>,
  cellSize: number,
  voxelHeight: number,
  waterLevel: number
): Promise<TerrainData[]> {
  if (coords.length === 0) return [];
  if (isTauri()) {
    try {
      const specs = coords.map((item) => {
        const step = item.lodStep ?? 1;
        return {
          startX: item.cx * config.chunkSize,
          startZ: item.cz * config.chunkSize,
          cells: Math.max(4, Math.floor(config.chunkSize / step)),
          step,
          biome: BIOME_TO_CODE[config.biome] ?? 0,
          seed: config.seed | 0,
          waterLevel
        };
      });
      const native = await generateTerrainChunksBatchNative(specs);
      if (native && native.length === coords.length) {
        return native.map((out, i) =>
          encodeTerrainGrid({
            width: specs[i].cells,
            depth: specs[i].cells,
            cellSize: cellSize * specs[i].step,
            voxelHeight,
            heights: out.heights,
            materials: out.materials,
            waterLevel
          })
        );
      }
    } catch {
      // Fall back cleanly to WASM/TS generator.
    }
  }
  return coords.map((item) =>
    generateStreamChunkData(config, item.cx, item.cz, cellSize, voxelHeight, waterLevel, item.lodStep ?? 1)
  );
}
