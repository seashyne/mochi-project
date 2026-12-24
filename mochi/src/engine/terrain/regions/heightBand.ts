import { TERRAIN_MATERIALS, TERRAIN_MAX_HEIGHT, type TerrainData, type TerrainBrush } from '../types';
import { decodeTerrainGrid, encodeTerrainGrid } from '../data/codec';
import { bitsBetween, putSolid, solidAt } from '../data/columns';
import { clampRect } from './bounds';
import { editTide } from '../water/levels';

export function fillBand(data: TerrainData, brush: TerrainBrush) {
  const top = brush.top ?? TERRAIN_MAX_HEIGHT;
  if (brush.material === 'water') return editTide(data, brush.region, top);
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const area = clampRect(grid, brush.region);
  const solid = bitsBetween(brush.bottom ?? 0, top);
  const material = TERRAIN_MATERIALS.indexOf(brush.material);

  for (let z = area.z; z < area.z + area.depth; z++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      const index = z * grid.width + x;
      if (brush.source && TERRAIN_MATERIALS[grid.materials[index]] !== brush.source) continue;
      putSolid(grid, index, solidAt(grid, index) | solid);
      grid.materials[index] = material;
    }
  }
  return { ...data, cuts: undefined, caveFloors: undefined, caveCeilings: undefined, ...encodeTerrainGrid(grid) };
}
