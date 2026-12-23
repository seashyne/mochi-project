import * as THREE from 'three';
import { TERRAIN_MATERIAL_COLORS } from '../types';
import { terrainMaterialAt, type TerrainGrid } from '../data/codec';
import { hasAnyCaves, hasCaveCell } from '../data/caves';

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
