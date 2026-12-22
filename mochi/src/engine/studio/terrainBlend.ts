import { invokeTauri, isTauri } from '../../native/tauriBridge';
import { getWasmKernel } from '../physics/wasmPhysics';
import type { TerrainData } from './advancedTypes';
import { decodeTerrainGrid, encodeTerrainGrid, type TerrainGrid } from './terrainCodec';

function pack(grid: TerrainGrid) {
  const n = grid.width * grid.depth;
  const packed = new Uint8Array(n * 4);
  packed.set(grid.heights);
  packed.set(grid.materials, n);
  if (grid.caveFloors) packed.set(grid.caveFloors, n * 2);
  if (grid.caveCeilings) packed.set(grid.caveCeilings, n * 3);
  return packed;
}

export function mixBiomesReference(a: Uint8Array, b: Uint8Array, width: number, band: number, seed: number) {
  const n = a.length / 4;
  const result = new Uint8Array(a.length);
  const span = 32 * Math.max(1, Math.min(64, band));
  for (let i = 0; i < n; i++) {
    const z = Math.floor(i / width);
    const wave = Math.abs((Math.trunc(z * 32 / width) + (seed & 31)) % 32 - 16) - 8;
    const delta = (2 * (i % width) + 1 - width) * 16 + Math.trunc(wave * width / 2);
    const w = Math.max(0, Math.min(span, delta + span / 2));
    result[i] = Math.round((a[i] * (span - w) + b[i] * w) / span);
    const source = delta < 0 ? a : b;
    result[i + n] = source[i + n];
    if (source[i + n * 2] < source[i + n * 3] && source[i + n * 3] < result[i]) {
      result[i + n * 2] = source[i + n * 2];
      result[i + n * 3] = source[i + n * 3];
    }
  }
  return result;
}

export function mixBiomesWasm(a: Uint8Array, b: Uint8Array, width: number, band: number, seed: number) {
  const kernel = getWasmKernel();
  if (!kernel?.mix_biomes || a.length !== b.length || a.length > 16384 || a.length % (4 * width)) return null;
  kernel.scratch_reset();
  const pa = kernel.scratch_alloc(a.length, 4);
  const pb = kernel.scratch_alloc(b.length, 4);
  const out = kernel.scratch_alloc(a.length, 4);
  const bytes = new Uint8Array(kernel.memory.buffer);
  bytes.set(a, pa);
  bytes.set(b, pb);
  const count = kernel.mix_biomes(pa, pb, width, a.length / (4 * width), band, seed, out);
  return count === a.length ? bytes.slice(out, out + count) : null;
}

export async function blendTerrain(first: TerrainData, second: TerrainData, band: number, seed: number) {
  const left = decodeTerrainGrid(first);
  const right = decodeTerrainGrid(second);
  if (!left || !right || left.width !== right.width || left.depth !== right.depth) throw new RangeError('Biome dimensions');
  const { width, depth } = left;
  const n = width * depth;
  const a = pack(left), b = pack(right);
  const native = isTauri() ? await invokeTauri<number[]>('mochi_mix_biomes', {
    a: Array.from(a), b: Array.from(b), width, band, seed
  }).catch(() => null) : null;
  const result = native?.length === a.length ? Uint8Array.from(native)
    : mixBiomesWasm(a, b, width, band, seed) ?? mixBiomesReference(a, b, width, band, seed);
  return encodeTerrainGrid({
    ...left, heights: result.subarray(0,n), materials: result.subarray(n,2*n),
    caveFloors: result.subarray(2*n,3*n), caveCeilings: result.subarray(3*n),
    waterLevel: Math.max(left.waterLevel ?? 0, right.waterLevel ?? 0)
  });
}
