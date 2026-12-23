// 3D Cave, Tunnel & Overhang voxel terrain extension: splits overhang columns into
// a walkable subterranean floor slab [0, caveFloor] + open tunnel [caveFloor, caveCeil]
// + suspended mountain roof slab [caveCeil, h] with both 3D geometry and physics colliders.

import * as THREE from 'three';
import { bitsBetween, solidAt, putSolid } from './terrainVolumeData';
import { encodeEditedTerrain } from './terrainEdit';
import { RigidBody } from '../physics';
import {
  TERRAIN_MATERIALS,
  TERRAIN_MATERIAL_COLORS,
  TERRAIN_MAX_HEIGHT,
  type TerrainData
} from './advancedTypes';
import {
  decodeTerrainGrid,
  terrainMaterialAt,
  type TerrainGrid
} from './terrainCodec';
import type { StudioObject } from './types';

export function hasCaveCell(grid: TerrainGrid, idx: number): boolean {
  if (!grid.caveFloors || !grid.caveCeilings) return false;
  const floor = grid.caveFloors[idx] ?? 0;
  const ceil = grid.caveCeilings[idx] ?? 0;
  const h = grid.heights[idx] ?? 0;
  return ceil > floor && ceil < h;
}

export function hasAnyCaves(grid: TerrainGrid): boolean {
  if (!grid.caveFloors || !grid.caveCeilings) return false;
  for (let i = 0; i < grid.heights.length; i++) {
    if (hasCaveCell(grid, i)) return true;
  }
  return false;
}

/** Replaces overhang cell heights with `caveFloor` so the base mesher/collider builds the cave floor. */
export function prepareBaseGridForCaveMeshing(grid: TerrainGrid): TerrainGrid {
  if (!hasAnyCaves(grid)) return grid;
  const heights = new Uint8Array(grid.heights);
  for (let i = 0; i < heights.length; i++) {
    if (hasCaveCell(grid, i)) {
      heights[i] = grid.caveFloors![i];
    }
  }
  return { ...grid, heights };
}

/** Appends suspended roof/arch geometry [caveCeil, h] for all 3D cave/tunnel cells. */
export function mergeCaveOverhangGeometry(
  baseGeometry: THREE.BufferGeometry,
  grid: TerrainGrid
): THREE.BufferGeometry {
  if (!hasAnyCaves(grid)) return baseGeometry;

  const halfW = -(grid.width * grid.cellSize) / 2;
  const halfD = -(grid.depth * grid.cellSize) / 2;
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  let caveQuads = 0;
  const top = new THREE.Color();
  const side = new THREE.Color();
  const ceiling = new THREE.Color();

  const emitQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    c: THREE.Color
  ) => {
    caveQuads += 1;
    for (const v of [p0, p1, p2, p0, p2, p3]) {
      pos.push(v[0], v[1], v[2]);
      norm.push(n[0], n[1], n[2]);
      col.push(c.r, c.g, c.b);
    }
  };

  const neighborRoofSpan = (nx: number, nz: number): [number, number] => {
    if (nx < 0 || nz < 0 || nx >= grid.width || nz >= grid.depth) return [0, 0];
    const nIdx = nz * grid.width + nx;
    const nh = grid.heights[nIdx];
    if (nh === 0) return [0, 0];
    if (hasCaveCell(grid, nIdx)) return [grid.caveCeilings![nIdx], nh];
    return [0, nh];
  };

  for (let z = 0; z < grid.depth; z++) {
    const z0 = halfD + z * grid.cellSize;
    const z1 = z0 + grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const idx = z * grid.width + x;
      if (!hasCaveCell(grid, idx)) continue;
      const yLo = grid.caveCeilings![idx] * grid.voxelHeight;
      const yHi = grid.heights[idx] * grid.voxelHeight;
      const x0 = halfW + x * grid.cellSize;
      const x1 = x0 + grid.cellSize;

      top.set(TERRAIN_MATERIAL_COLORS[terrainMaterialAt(grid, x, z)]);
      side.copy(top).multiplyScalar(0.72);
      ceiling.copy(top).multiplyScalar(0.45);

      // Roof top surface + cave underside ceiling
      emitQuad([x0, yHi, z0], [x0, yHi, z1], [x1, yHi, z1], [x1, yHi, z0], [0, 1, 0], top);
      emitQuad([x0, yLo, z1], [x0, yLo, z0], [x1, yLo, z0], [x1, yLo, z1], [0, -1, 0], ceiling);

      const [, eastHi] = neighborRoofSpan(x + 1, z);
      if (eastHi * grid.voxelHeight < yHi) {
        const startY = Math.max(yLo, eastHi * grid.voxelHeight);
        emitQuad([x1, startY, z0], [x1, yHi, z0], [x1, yHi, z1], [x1, startY, z1], [1, 0, 0], side);
      }
      const [, westHi] = neighborRoofSpan(x - 1, z);
      if (westHi * grid.voxelHeight < yHi) {
        const startY = Math.max(yLo, westHi * grid.voxelHeight);
        emitQuad([x0, startY, z1], [x0, yHi, z1], [x0, yHi, z0], [x0, startY, z0], [-1, 0, 0], side);
      }
      const [, southHi] = neighborRoofSpan(x, z + 1);
      if (southHi * grid.voxelHeight < yHi) {
        const startY = Math.max(yLo, southHi * grid.voxelHeight);
        emitQuad([x1, startY, z1], [x1, yHi, z1], [x0, yHi, z1], [x0, startY, z1], [0, 0, 1], side);
      }
      const [, northHi] = neighborRoofSpan(x, z - 1);
      if (northHi * grid.voxelHeight < yHi) {
        const startY = Math.max(yLo, northHi * grid.voxelHeight);
        emitQuad([x0, startY, z0], [x0, yHi, z0], [x1, yHi, z0], [x1, startY, z0], [0, 0, -1], side);
      }
    }
  }

  if (caveQuads === 0) return baseGeometry;

  const basePos = baseGeometry.getAttribute('position')?.array as Float32Array | undefined;
  const baseNorm = baseGeometry.getAttribute('normal')?.array as Float32Array | undefined;
  const baseCol = baseGeometry.getAttribute('color')?.array as Float32Array | undefined;

  const concatF32 = (a: Float32Array | undefined, b: number[]): Float32Array => {
    const aLen = a ? a.length : 0;
    const out = new Float32Array(aLen + b.length);
    if (a) out.set(a, 0);
    out.set(b, aLen);
    return out;
  };

  baseGeometry.setAttribute('position', new THREE.Float32BufferAttribute(concatF32(basePos, pos), 3));
  baseGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(concatF32(baseNorm, norm), 3));
  baseGeometry.setAttribute('color', new THREE.Float32BufferAttribute(concatF32(baseCol, col), 3));
  baseGeometry.computeBoundingSphere();
  baseGeometry.userData = {
    ...baseGeometry.userData,
    quadCount: (Number(baseGeometry.userData?.quadCount) || 0) + caveQuads,
    caveQuads
  };
  return baseGeometry;
}

/** Builds suspended static box colliders for cave/tunnel overhang roofs [caveCeil, h]. */
export function buildCaveRoofBodies(obj: StudioObject, grid: TerrainGrid): RigidBody[] {
  if (!hasAnyCaves(grid)) return [];
  const sx = Math.max(0.05, obj.scale?.x ?? 1);
  const sy = Math.max(0.05, obj.scale?.y ?? 1);
  const sz = Math.max(0.05, obj.scale?.z ?? 1);
  const originX = -(grid.width * grid.cellSize) / 2;
  const originZ = -(grid.depth * grid.cellSize) / 2;
  const p = obj.position;
  const bodies: RigidBody[] = [];

  for (let z = 0; z < grid.depth; z++) {
    let x = 0;
    while (x < grid.width) {
      const idx = z * grid.width + x;
      if (!hasCaveCell(grid, idx)) {
        x += 1;
        continue;
      }
      const ceil = grid.caveCeilings![idx];
      const top = grid.heights[idx];
      let x1 = x + 1;
      while (
        x1 < grid.width &&
        hasCaveCell(grid, z * grid.width + x1) &&
        grid.caveCeilings![z * grid.width + x1] === ceil &&
        grid.heights[z * grid.width + x1] === top
      ) {
        x1 += 1;
      }
      const width = (x1 - x) * grid.cellSize * sx;
      const depth = grid.cellSize * sz;
      const slabHeight = (top - ceil) * grid.voxelHeight * sy;
      const centerY = ((ceil + top) / 2) * grid.voxelHeight * sy;
      bodies.push(
        new RigidBody({
          id: `terrain_${obj.id}_roof_${bodies.length}`,
          type: 'static',
          position: {
            x: p.x + (originX + ((x + x1) / 2) * grid.cellSize) * sx,
            y: p.y + centerY,
            z: p.z + (originZ + (z + 0.5) * grid.cellSize) * sz
          },
          shape: {
            type: 'box',
            halfExtents: { x: width / 2, y: slabHeight / 2, z: depth / 2 }
          },
          userData: { ownerId: obj.id, terrain: true, caveRoof: true }
        })
      );
      x = x1;
    }
  }
  return bodies;
}

/** Carves a 3D capsule tunnel or spherical cave between two local points. */
export function carveTerrainTunnel(
  data: TerrainData,
  opts: {
    startX: number;
    startY: number;
    startZ: number;
    endX: number;
    endY: number;
    endZ: number;
    radius: number;
  }
): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const count = grid.width * grid.depth;
  if (!grid.caveFloors) grid.caveFloors = new Uint8Array(count);
  if (!grid.caveCeilings) grid.caveCeilings = new Uint8Array(count);

  const halfW = -(grid.width * grid.cellSize) / 2;
  const halfD = -(grid.depth * grid.cellSize) / 2;
  const r = Math.max(1.5, opts.radius);
  const rockIdx = Math.max(0, TERRAIN_MATERIALS.indexOf('rock'));
  const abX = opts.endX - opts.startX;
  const abY = opts.endY - opts.startY;
  const abZ = opts.endZ - opts.startZ;
  const abLenSq = abX * abX + abZ * abZ;

  for (let z = 0; z < grid.depth; z++) {
    const wz = halfD + (z + 0.5) * grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const wx = halfW + (x + 0.5) * grid.cellSize;
      const t = abLenSq > 1e-4
        ? Math.max(0, Math.min(1, ((wx - opts.startX) * abX + (wz - opts.startZ) * abZ) / abLenSq))
        : 0;
      const cx = opts.startX + abX * t;
      const cy = opts.startY + abY * t;
      const cz = opts.startZ + abZ * t;
      const horizSq = (wx - cx) * (wx - cx) + (wz - cz) * (wz - cz);
      if (horizSq > r * r) continue;

      const idx = z * grid.width + x;
      const spanY = Math.sqrt(Math.max(1, r * r - horizSq));
      const floorVox = Math.max(1, Math.floor(Math.max(0, cy - spanY) / grid.voxelHeight));
      const ceilVox = Math.max(floorVox + 2, Math.ceil((cy + spanY) / grid.voxelHeight));
      if (data.smooth || data.cuts) {
        putSolid(grid,idx,solidAt(grid,idx)&~bitsBetween(floorVox,ceilVox));
        continue;
      }
      if (grid.heights[idx] < ceilVox + 1) {
        grid.heights[idx] = Math.min(TERRAIN_MAX_HEIGHT, ceilVox + 2);
        grid.materials[idx] = rockIdx;
      }
      grid.caveFloors[idx] = floorVox;
      grid.caveCeilings[idx] = Math.min(grid.heights[idx] - 1, ceilVox);
    }
  }
  return encodeEditedTerrain(data,grid);
}
