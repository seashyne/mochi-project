// WASM kernel bridge for voxel terrain meshing (exposed-face and 2D greedy)
// and scanline-merged static collider generation. Uses the kernel's O(1) scratch
// arena so terrain sculpting causes zero heap churn.

import * as THREE from 'three';
import { getWasmKernel } from '../physics/wasmPhysics';
import { buildTerrainMeshNative, isTauri } from '../../native/tauriBridge';
import { TERRAIN_MATERIALS, TERRAIN_MATERIAL_COLORS } from './advancedTypes';
import type { TerrainGrid } from './terrainCodec';

const MAX_QUADS = 60_000;

export interface TerrainRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height: number;
}

let cachedPalette: Float32Array | null = null;

function paletteRgb(): Float32Array {
  if (cachedPalette) return cachedPalette;
  const out = new Float32Array(TERRAIN_MATERIALS.length * 3);
  const color = new THREE.Color();
  for (let i = 0; i < TERRAIN_MATERIALS.length; i++) {
    color.set(TERRAIN_MATERIAL_COLORS[TERRAIN_MATERIALS[i]]);
    out[i * 3] = color.r;
    out[i * 3 + 1] = color.g;
    out[i * 3 + 2] = color.b;
  }
  cachedPalette = out;
  return out;
}

export function buildTerrainMeshWasm(
  grid: TerrainGrid,
  greedy = false
): THREE.BufferGeometry | null {
  const kernel = getWasmKernel();
  if (!kernel) return null;

  const cells = grid.width * grid.depth;
  const maxQuads = Math.min(MAX_QUADS, cells * 6);
  if (maxQuads === 0) return null;

  const palette = paletteRgb();
  const outFloats = maxQuads * 18;

  // Allocate all scratch pointers before reading memory.buffer so growth never
  // detaches an earlier view.
  kernel.scratch_reset();
  const hPtr = kernel.scratch_alloc(cells, 4);
  const mPtr = kernel.scratch_alloc(cells, 4);
  const pPtr = kernel.scratch_alloc(palette.byteLength, 4);
  const posPtr = kernel.scratch_alloc(outFloats * 4, 4);
  const normPtr = kernel.scratch_alloc(outFloats * 4, 4);
  const colPtr = kernel.scratch_alloc(outFloats * 4, 4);

  const mem = kernel.memory.buffer;
  new Uint8Array(mem, hPtr, cells).set(grid.heights);
  new Uint8Array(mem, mPtr, cells).set(grid.materials);
  new Float32Array(mem, pPtr, palette.length).set(palette);

  const quads = kernel.build_terrain_mesh(
    hPtr,
    mPtr,
    pPtr,
    TERRAIN_MATERIALS.length,
    grid.width,
    grid.depth,
    grid.cellSize,
    grid.voxelHeight,
    greedy ? 1 : 0,
    maxQuads,
    posPtr,
    normPtr,
    colPtr
  );

  const count = quads * 18;
  const afterMem = kernel.memory.buffer;
  const positions = new Float32Array(afterMem, posPtr, count).slice();
  const normals = new Float32Array(afterMem, normPtr, count).slice();
  const colors = new Float32Array(afterMem, colPtr, count).slice();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  geometry.userData = { quadCount: quads, terrain: true, greedy };
  return geometry;
}

export function buildTerrainCollidersWasm(
  grid: TerrainGrid,
  maxRects: number
): TerrainRect[] | null {
  const kernel = getWasmKernel();
  if (!kernel) return null;

  const cells = grid.width * grid.depth;
  if (cells === 0 || maxRects <= 0) return [];

  kernel.scratch_reset();
  const hPtr = kernel.scratch_alloc(cells, 4);
  const outPtr = kernel.scratch_alloc(maxRects * 5 * 4, 4);

  new Uint8Array(kernel.memory.buffer, hPtr, cells).set(grid.heights);

  const count = kernel.build_terrain_colliders(
    hPtr,
    grid.width,
    grid.depth,
    maxRects,
    outPtr
  );

  const raw = new Uint32Array(kernel.memory.buffer, outPtr, count * 5);
  const rects: TerrainRect[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const base = i * 5;
    rects[i] = {
      x0: raw[base],
      x1: raw[base + 1],
      z0: raw[base + 2],
      z1: raw[base + 3],
      height: raw[base + 4]
    };
  }
  return rects;
}

/**
 * Asynchronous terrain mesh builder that offloads meshing to the native Rust thread pool
 * inside Tauri desktop/Android builds and degrades to in-process WASM on pure web.
 */
export async function buildTerrainMeshAsync(
  grid: TerrainGrid,
  greedy = false
): Promise<THREE.BufferGeometry | null> {
  if (isTauri() && grid.width * grid.depth > 0) {
    try {
      const res = await buildTerrainMeshNative({
        heights: Array.from(grid.heights),
        materials: Array.from(grid.materials),
        paletteRgb: Array.from(paletteRgb()),
        width: grid.width,
        depth: grid.depth,
        cellSize: grid.cellSize,
        voxelHeight: grid.voxelHeight,
        greedy
      });
      if (res) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(res.positions, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(res.normals, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(res.colors, 3));
        geometry.computeBoundingSphere();
        geometry.userData = { quadCount: res.quadCount, terrain: true, greedy };
        return geometry;
      }
    } catch {
      // Fall back to in-process WASM mesher.
    }
  }
  return buildTerrainMeshWasm(grid, greedy);
}
