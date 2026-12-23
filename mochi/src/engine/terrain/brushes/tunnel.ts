import { TERRAIN_MAX_HEIGHT, TERRAIN_MATERIALS, type TerrainData } from '../types';
import { bitsBetween, solidAt, putSolid } from '../data/columns';
import { decodeTerrainGrid, encodeEditedTerrain } from '../data/codec';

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
