// Exposed-face and 2D greedy voxel meshing for Terrain objects.
// Routes through the Rust WASM kernel when available, keeping the pure
// TypeScript implementation below as both fallback and parity reference.

import * as THREE from 'three';
import { TERRAIN_MATERIAL_COLORS } from './advancedTypes';
import { decodeTerrainGrid, terrainMaterialAt, TerrainGrid } from './terrainCodec';
import type { TerrainData } from './advancedTypes';
import { mergeCaveOverhangGeometry, prepareBaseGridForCaveMeshing } from './terrainCaveMesh';
import { volumeMesh, volumeMeshAsync, isVolume } from './terrainVolume';
import { addTerrainGrain } from './terrainSurface';
import { buildTerrainMeshAsync, buildTerrainMeshWasm } from './terrainWasm';

const MAX_QUADS = 60_000;

export interface TerrainMeshOptions {
  /** Enable 2D greedy face merging to drastically cut triangle count. Default false. */
  greedy?: boolean;
  /** Keep the outer vertices of adjacent generated chunks on the shared boundary. */
  chunkBoundary?: boolean;
  /** Set false to force the pure TypeScript reference path (tests & benchmarks). */
  useKernel?: boolean;
}

type Point = [number, number, number];

interface MeshBuffers {
  positions: number[];
  normals: number[];
  colors: number[];
  quads: number;
}

function pushQuad(
  buf: MeshBuffers,
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  normal: Point,
  color: THREE.Color
): void {
  if (buf.quads >= MAX_QUADS) return;
  buf.quads += 1;
  const vertices = [p0, p1, p2, p0, p2, p3];
  for (const v of vertices) {
    buf.positions.push(v[0], v[1], v[2]);
    buf.normals.push(normal[0], normal[1], normal[2]);
    buf.colors.push(color.r, color.g, color.b);
  }
}

function heightAt(grid: TerrainGrid, x: number, z: number): number {
  if (x < 0 || z < 0 || x >= grid.width || z >= grid.depth) return 0;
  return grid.heights[z * grid.width + x];
}

function emitExposedTs(grid: TerrainGrid, buf: MeshBuffers): void {
  const halfW = -(grid.width * grid.cellSize) / 2;
  const halfD = -(grid.depth * grid.cellSize) / 2;
  const top = new THREE.Color();
  const side = new THREE.Color();
  const bottom = new THREE.Color();

  for (let z = 0; z < grid.depth; z++) {
    const z0 = halfD + z * grid.cellSize;
    const z1 = z0 + grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const h = heightAt(grid, x, z);
      if (h === 0) continue;
      const y = h * grid.voxelHeight;
      const x0 = halfW + x * grid.cellSize;
      const x1 = x0 + grid.cellSize;

      top.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]);
      side.copy(top).multiplyScalar(0.72);
      bottom.copy(top).multiplyScalar(0.48);

      pushQuad(buf, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0], top);
      pushQuad(buf, [x0, 0, z1], [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [0, -1, 0], bottom);

      const east = heightAt(grid, x + 1, z) * grid.voxelHeight;
      if (east < y) pushQuad(buf, [x1, east, z0], [x1, y, z0], [x1, y, z1], [x1, east, z1], [1, 0, 0], side);
      const west = heightAt(grid, x - 1, z) * grid.voxelHeight;
      if (west < y) pushQuad(buf, [x0, west, z1], [x0, y, z1], [x0, y, z0], [x0, west, z0], [-1, 0, 0], side);
      const south = heightAt(grid, x, z + 1) * grid.voxelHeight;
      if (south < y) pushQuad(buf, [x1, south, z1], [x1, y, z1], [x0, y, z1], [x0, south, z1], [0, 0, 1], side);
      const north = heightAt(grid, x, z - 1) * grid.voxelHeight;
      if (north < y) pushQuad(buf, [x0, north, z0], [x0, y, z0], [x1, y, z0], [x1, north, z0], [0, 0, -1], side);
    }
  }
}

function emitGreedyTs(grid: TerrainGrid, buf: MeshBuffers): void {
  const { width, depth, cellSize, voxelHeight, heights, materials } = grid;
  const halfW = -(width * cellSize) / 2;
  const halfD = -(depth * cellSize) / 2;
  const visited = new Uint8Array(width * depth);
  const color = new THREE.Color();

  // Top faces
  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      const idx = z * width + x;
      const h = heights[idx];
      if (h === 0 || visited[idx]) continue;
      const mat = materials[idx];
      let x1 = x + 1;
      while (x1 < width && !visited[z * width + x1] && heights[z * width + x1] === h && materials[z * width + x1] === mat) x1++;
      let z1 = z + 1;
      outerTop: while (z1 < depth) {
        for (let px = x; px < x1; px++) {
          const n = z1 * width + px;
          if (visited[n] || heights[n] !== h || materials[n] !== mat) break outerTop;
        }
        z1++;
      }
      for (let rz = z; rz < z1; rz++) visited.fill(1, rz * width + x, rz * width + x1);
      color.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]);
      const wx0 = halfW + x * cellSize;
      const wx1 = halfW + x1 * cellSize;
      const wz0 = halfD + z * cellSize;
      const wz1 = halfD + z1 * cellSize;
      const y = h * voxelHeight;
      pushQuad(buf, [wx0, y, wz0], [wx0, y, wz1], [wx1, y, wz1], [wx1, y, wz0], [0, 1, 0], color);
    }
  }

  // Bottom faces
  visited.fill(0);
  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      const idx = z * width + x;
      if (heights[idx] === 0 || visited[idx]) continue;
      const mat = materials[idx];
      let x1 = x + 1;
      while (x1 < width && !visited[z * width + x1] && heights[z * width + x1] !== 0 && materials[z * width + x1] === mat) x1++;
      let z1 = z + 1;
      outerBot: while (z1 < depth) {
        for (let px = x; px < x1; px++) {
          const n = z1 * width + px;
          if (visited[n] || heights[n] === 0 || materials[n] !== mat) break outerBot;
        }
        z1++;
      }
      for (let rz = z; rz < z1; rz++) visited.fill(1, rz * width + x, rz * width + x1);
      color.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]).multiplyScalar(0.48);
      const wx0 = halfW + x * cellSize;
      const wx1 = halfW + x1 * cellSize;
      const wz0 = halfD + z * cellSize;
      const wz1 = halfD + z1 * cellSize;
      pushQuad(buf, [wx0, 0, wz1], [wx0, 0, wz0], [wx1, 0, wz0], [wx1, 0, wz1], [0, -1, 0], color);
    }
  }

  // East / West walls
  for (let x = 0; x < width; x++) {
    const wx0 = halfW + x * cellSize;
    const wx1 = wx0 + cellSize;
    for (const [dx, nx, wallX] of [[1, 1, wx1], [-1, -1, wx0]] as const) {
      let z = 0;
      while (z < depth) {
        const idx = z * width + x;
        const h = heights[idx];
        const nb = heightAt(grid, x + dx, z);
        if (h <= nb) { z++; continue; }
        const mat = materials[idx];
        let z1 = z + 1;
        while (z1 < depth && heights[z1 * width + x] === h && heightAt(grid, x + dx, z1) === nb && materials[z1 * width + x] === mat) z1++;
        color.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]).multiplyScalar(0.72);
        const wz0 = halfD + z * cellSize;
        const wz1 = halfD + z1 * cellSize;
        const yLo = nb * voxelHeight;
        const yHi = h * voxelHeight;
        if (dx > 0) pushQuad(buf, [wallX, yLo, wz0], [wallX, yHi, wz0], [wallX, yHi, wz1], [wallX, yLo, wz1], [nx, 0, 0], color);
        else pushQuad(buf, [wallX, yLo, wz1], [wallX, yHi, wz1], [wallX, yHi, wz0], [wallX, yLo, wz0], [nx, 0, 0], color);
        z = z1;
      }
    }
  }

  // South / North walls
  for (let z = 0; z < depth; z++) {
    const wz0 = halfD + z * cellSize;
    const wz1 = wz0 + cellSize;
    for (const [dz, nz, wallZ] of [[1, 1, wz1], [-1, -1, wz0]] as const) {
      let x = 0;
      while (x < width) {
        const idx = z * width + x;
        const h = heights[idx];
        const nb = heightAt(grid, x, z + dz);
        if (h <= nb) { x++; continue; }
        const mat = materials[idx];
        let x1 = x + 1;
        while (x1 < width && heights[z * width + x1] === h && heightAt(grid, x1, z + dz) === nb && materials[z * width + x1] === mat) x1++;
        color.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]).multiplyScalar(0.72);
        const wx0 = halfW + x * cellSize;
        const wx1 = halfW + x1 * cellSize;
        const yLo = nb * voxelHeight;
        const yHi = h * voxelHeight;
        if (dz > 0) pushQuad(buf, [wx1, yLo, wallZ], [wx1, yHi, wallZ], [wx0, yHi, wallZ], [wx0, yLo, wallZ], [0, 0, nz], color);
        else pushQuad(buf, [wx0, yLo, wallZ], [wx0, yHi, wallZ], [wx1, yHi, wallZ], [wx1, yLo, wallZ], [0, 0, nz], color);
        x = x1;
      }
    }
  }
}

export function buildTerrainGeometryTypeScript(
  data: TerrainData,
  options?: Pick<TerrainMeshOptions, 'greedy' | 'chunkBoundary'>
): THREE.BufferGeometry {
  if (isVolume(data)) return volumeMesh(data,'ts',options?.chunkBoundary).geometry();
  const geometry = new THREE.BufferGeometry();
  const rawGrid = decodeTerrainGrid(data);
  if (!rawGrid) return geometry;
  const grid = prepareBaseGridForCaveMeshing(rawGrid);

  const greedy = options?.greedy === true;
  const buf: MeshBuffers = { positions: [], normals: [], colors: [], quads: 0 };
  if (greedy) emitGreedyTs(grid, buf);
  else emitExposedTs(grid, buf);

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geometry.computeBoundingSphere();
  geometry.userData = { quadCount: buf.quads, terrain: true, greedy };
  return mergeCaveOverhangGeometry(geometry, rawGrid);
}

export function buildTerrainGeometry(
  data: TerrainData,
  options?: TerrainMeshOptions
): THREE.BufferGeometry {
  const greedy = options?.greedy === true;
  if (isVolume(data) && options?.useKernel !== false) return volumeMesh(data,'auto',options?.chunkBoundary).geometry();
  if (options?.useKernel !== false) {
    const rawGrid = decodeTerrainGrid(data);
    if (!rawGrid) return new THREE.BufferGeometry();
    const baseGrid = prepareBaseGridForCaveMeshing(rawGrid);
    const wasmGeom = buildTerrainMeshWasm(baseGrid, greedy);
    if (wasmGeom) return mergeCaveOverhangGeometry(wasmGeom, rawGrid);
  }
  return buildTerrainGeometryTypeScript(data, { greedy, chunkBoundary: options?.chunkBoundary });
}

/**
 * Async terrain mesh builder: uses native multi-core Rust (`mochi_build_terrain_mesh`)
 * on Desktop Tauri and degrades seamlessly to in-process WASM/TS on Web.
 */
export async function buildTerrainGeometryAsync(
  data: TerrainData,
  options?: TerrainMeshOptions
): Promise<THREE.BufferGeometry> {
  const greedy = options?.greedy === true;
  if (isVolume(data) && options?.useKernel !== false) return (await volumeMeshAsync(data,options?.chunkBoundary)).geometry();
  if (options?.useKernel !== false) {
    const rawGrid = decodeTerrainGrid(data);
    if (!rawGrid) return new THREE.BufferGeometry();
    const baseGrid = prepareBaseGridForCaveMeshing(rawGrid);
    const nativeOrWasm = await buildTerrainMeshAsync(baseGrid, greedy);
    if (nativeOrWasm) return mergeCaveOverhangGeometry(nativeOrWasm, rawGrid);
  }
  return buildTerrainGeometryTypeScript(data, { greedy, chunkBoundary: options?.chunkBoundary });
}

export function createTerrainMaterial(): THREE.Material {
  return addTerrainGrain(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: false
  }));
}
