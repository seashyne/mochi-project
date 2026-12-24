// Single-span legacy caves are still read from existing projects.
import type { TerrainGrid } from './codec';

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
