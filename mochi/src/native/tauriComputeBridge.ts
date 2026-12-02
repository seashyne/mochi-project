// Extended Tauri v2 multithreaded Rust compute IPC helpers (Rayon terrain chunks,
// parallel open-world chunk batches, and off-thread LOD mesh decimation).

import { invokeTauri } from './tauriBridge';

export interface TerrainChunkNativeRequest {
  startX: number;
  startZ: number;
  cells: number;
  step: number;
  biome: number;
  seed: number;
  waterLevel: number;
}

export interface TerrainChunkNativeResult {
  heights: Uint8Array;
  materials: Uint8Array;
}

export interface SimplifyMeshNativeRequest {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  cellSize: number;
}

export interface SimplifyMeshNativeResult {
  positions: Float32Array;
  indices: Uint32Array;
  sources: Uint32Array;
  vertexCount: number;
  indexCount: number;
}

export interface CsgMeshNativeInput {
  positions: number[];
  normals: number[];
}

export interface CsgBooleanNativeResult {
  positions: number[];
  normals: number[];
  center: [number, number, number];
  scale: [number, number, number];
}

/** Generates a single procedural terrain chunk via Rayon multi-core Rust on Desktop. */
export async function generateTerrainChunkNative(
  req: TerrainChunkNativeRequest
): Promise<TerrainChunkNativeResult | null> {
  const res = await invokeTauri<{ heights: number[]; materials: number[] }>(
    'mochi_generate_terrain_chunk',
    { req }
  );
  if (!res) return null;
  return {
    heights: Uint8Array.from(res.heights),
    materials: Uint8Array.from(res.materials)
  };
}

/** Generates a batch of open-world terrain chunks in parallel across all CPU cores (Rayon). */
export async function generateTerrainChunksBatchNative(
  chunks: TerrainChunkNativeRequest[]
): Promise<TerrainChunkNativeResult[] | null> {
  if (chunks.length === 0) return [];
  const res = await invokeTauri<Array<{ heights: number[]; materials: number[] }>>(
    'mochi_generate_terrain_chunks_batch',
    { chunks }
  );
  if (!res) return null;
  return res.map((entry) => ({
    heights: Uint8Array.from(entry.heights),
    materials: Uint8Array.from(entry.materials)
  }));
}

/** Offloads heavy LOD mesh decimation to the native Rust blocking worker pool. */
export async function simplifyMeshNative(
  req: SimplifyMeshNativeRequest
): Promise<SimplifyMeshNativeResult | null> {
  const res = await invokeTauri<{
    positions: number[];
    indices: number[];
    sources: number[];
    vertexCount: number;
    indexCount: number;
  }>('mochi_simplify_mesh', {
    req: {
      positions: Array.from(req.positions),
      indices: Array.from(req.indices),
      cellSize: req.cellSize
    }
  });
  if (!res) return null;
  return {
    positions: Float32Array.from(res.positions),
    indices: Uint32Array.from(res.indices),
    sources: Uint32Array.from(res.sources),
    vertexCount: res.vertexCount,
    indexCount: res.indexCount
  };
}

/** Offloads CSG Boolean Union/Subtract to native Rust (`mochi-kernel`) on Desktop. */
export async function csgBooleanNative(
  op: 'union' | 'subtract',
  meshes: CsgMeshNativeInput[]
): Promise<CsgBooleanNativeResult | null> {
  if (meshes.length < 2) return null;
  const res = await invokeTauri<CsgBooleanNativeResult | null>('mochi_csg_boolean', {
    req: { op, meshes }
  });
  return res ?? null;
}
