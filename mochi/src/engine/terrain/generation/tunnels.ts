import type { TerrainData } from '../types';
import { decodeTerrainGrid, encodeTerrainGrid } from '../data/codec';
import { bitsBetween, putSolid, solidAt } from '../data/columns';

/** Generate two winding tunnels at different elevations, including exposed entrances. */
export function carveTunnels(data: TerrainData, seed: number) {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  for (let z = 0; z < grid.depth; z++) {
    for (let x = 0; x < grid.width; x++) {
      const index = z * grid.width + x;
      if (grid.heights[index] < 2) continue;
      const original = solidAt(grid, index);
      let mask = original;
      const lowerDistance = Math.abs(z - grid.depth * (0.47 + 0.13 * Math.sin(x * 0.27 + seed)));
      const upperDistance = Math.abs(x - grid.width * (0.57 + 0.1 * Math.cos(z * 0.34 + seed)));
      if (lowerDistance < 2.2) mask &= ~bitsBetween(1, lowerDistance < 1.5 ? 4 : 3);
      if (upperDistance < 1.8) mask &= ~bitsBetween(5, 8);
      if (mask !== original) putSolid(grid, index, mask);
    }
  }
  return { ...data, cuts: undefined, caveFloors: undefined, caveCeilings: undefined, ...encodeTerrainGrid(grid) };
}
