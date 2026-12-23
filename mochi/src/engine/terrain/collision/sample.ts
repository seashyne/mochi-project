import { seaAt } from '../data/columns';
import { isVolume } from '../meshing/volume';
import { surfaceHeight } from './surface';
import type { TerrainMaterialId } from '../types';
import { decodeTerrainGrid, terrainCellAt, terrainMaterialAt } from '../data/codec';
import type { StudioObject } from '../../studio/types';

export interface TerrainWorldSample {
  inBounds: boolean;
  groundY: number;
  waterY: number | null;
  waterDepth: number;
  material: TerrainMaterialId;
  submergedDepth: number;
}

const OUT_OF_BOUNDS_SAMPLE: TerrainWorldSample = {
  inBounds: false, groundY: 0, waterY: null, waterDepth: 0, material: 'grass', submergedDepth: 0
};

export function sampleTerrainWorld(
  obj: StudioObject,
  worldX: number,
  worldZ: number,
  probeY?: number
): TerrainWorldSample {
  if (!obj.terrain) return OUT_OF_BOUNDS_SAMPLE;
  const grid = decodeTerrainGrid(obj.terrain);
  if (!grid) return OUT_OF_BOUNDS_SAMPLE;

  const sx = Math.max(0.05, obj.scale?.x ?? 1);
  const sy = Math.max(0.05, obj.scale?.y ?? 1);
  const sz = Math.max(0.05, obj.scale?.z ?? 1);
  const cell = terrainCellAt(grid, { x: (worldX - obj.position.x) / sx, z: (worldZ - obj.position.z) / sz });
  if (!cell) return OUT_OF_BOUNDS_SAMPLE;

  const idx = cell.z * grid.width + cell.x;
  const rawH = grid.heights[idx];
  const mat = terrainMaterialAt(grid, cell.x, cell.z);
  const isPaintedWater = mat === 'water' && rawH > 0;
  const floorH = isPaintedWater ? (rawH >= 2 ? rawH - 1 : 0) : rawH;
  const surface = isVolume(obj.terrain);
  const top = surface ? surfaceHeight(obj,worldX,worldZ) : undefined;
  const cave = surface && probeY != null && (grid.cuts || grid.caveFloors) && top != null && probeY < top
    ? surfaceHeight(obj,worldX,worldZ,probeY+.05) : undefined;
  const groundY = cave ?? top ?? obj.position.y + (surface ? 0 : floorH) * grid.voxelHeight * sy;
  const levelY = seaAt(grid,idx) * grid.voxelHeight * sy;
  const hasWater = (levelY > 0 && groundY-obj.position.y < levelY) || isPaintedWater;
  const waterY = hasWater ? obj.position.y + Math.max(levelY, isPaintedWater ? rawH * grid.voxelHeight * sy : 0) : null;
  const waterDepth = waterY !== null ? Math.max(0, waterY - groundY) : 0;
  const submergedDepth = waterY !== null ? Math.max(0,waterY-(probeY ?? 0)) : 0;

  return { inBounds: true, groundY, waterY, waterDepth, material: hasWater ? 'water' : mat, submergedDepth };
}
