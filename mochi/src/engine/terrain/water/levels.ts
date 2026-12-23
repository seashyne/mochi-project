import { WATER_MATERIAL_INDEX, type TerrainData } from '../types';
import { decodeTerrainGrid, encodeTerrainGrid } from '../data/codec';
import { putSolid, solidAt } from '../data/columns';
import { clampRect } from '../regions/bounds';
import type { TerrainRect } from '../brushes/options';

/** Store tenths of a voxel plus one. Zero inherits the layer and one drains the cell. */
export function editTide(data: TerrainData, region: TerrainRect | undefined, level?: number) {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const area = clampRect(grid, region);
  const tides = grid.tides ??= new Uint32Array(grid.heights.length);
  const value = level == null ? 0 : 1 + Math.round(level * 10);

  for (let z = area.z; z < area.z + area.depth; z++) {
    const start = z * grid.width + area.x;
    const end = start + area.width;
    tides.fill(value, start, end);
    if (level == null) continue;
    // Remove the legacy surface water cell before applying an explicit level.
    for (let index = start; index < end; index++) {
      if (grid.materials[index] === WATER_MATERIAL_INDEX) putSolid(grid, index, solidAt(grid, index));
    }
  }
  return { ...data, tides: undefined, ...encodeTerrainGrid(grid) };
}
