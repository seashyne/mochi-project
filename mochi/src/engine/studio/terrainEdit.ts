// Pure sculpt operations. Every brush returns a fresh TerrainData so the Studio
// history store can snapshot it and undo a whole stroke in one step.

import {
  TERRAIN_MAX_HEIGHT,
  TERRAIN_MATERIALS,
  TerrainBrush,
  TerrainData
} from './advancedTypes';
import { decodeTerrainGrid, encodeTerrainGrid, TerrainGrid } from './terrainCodec';
import { applyTerrainBrushWasm } from './terrainWasmOps';

function neighbourhoodAverage(grid: TerrainGrid, x: number, z: number): number {
  let sum = 0;
  let count = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= grid.width || nz >= grid.depth) continue;
      sum += grid.heights[nz * grid.width + nx];
      count += 1;
    }
  }
  return count > 0 ? sum / count : grid.heights[z * grid.width + x];
}

/** TypeScript reference brush implementation (fallback & parity oracle). */
export function applyTerrainBrushTypeScript(
  data: TerrainData,
  centreX: number,
  centreZ: number,
  brush: TerrainBrush
): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;

  const radius = Math.max(1, Math.min(24, brush.radius));
  const strength = Math.max(0, Math.min(8, brush.strength));
  const materialIndex = Math.max(0, TERRAIN_MATERIALS.indexOf(brush.material));
  const rockIndex = Math.max(0, TERRAIN_MATERIALS.indexOf('rock'));
  const waterIndex = Math.max(0, TERRAIN_MATERIALS.indexOf('water'));
  const radiusSq = radius * radius;
  const originalHeights = new Uint8Array(grid.heights);
  if (brush.tool === 'cave') {
    const count = grid.width * grid.depth;
    if (!grid.caveFloors) grid.caveFloors = new Uint8Array(count);
    if (!grid.caveCeilings) grid.caveCeilings = new Uint8Array(count);
  }
  if (brush.tool === 'water') {
    grid.waterLevel = Math.max(grid.waterLevel ?? 0, 2.4);
  }

  for (let z = Math.max(0, centreZ - radius); z <= Math.min(grid.depth - 1, centreZ + radius); z++) {
    for (let x = Math.max(0, centreX - radius); x <= Math.min(grid.width - 1, centreX + radius); x++) {
      const dx = x - centreX;
      const dz = z - centreZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > radiusSq) continue;
      const falloff = 1 - Math.sqrt(distSq) / radius;
      const index = z * grid.width + x;
      const current = originalHeights[index];

      let nextHeight = grid.heights[index];
      switch (brush.tool) {
        case 'raise':
          nextHeight = Math.round(current + strength * falloff);
          break;
        case 'lower':
          nextHeight = Math.round(current - strength * falloff);
          break;
        case 'erase':
          nextHeight = 0;
          if (grid.caveFloors) grid.caveFloors[index] = 0;
          if (grid.caveCeilings) grid.caveCeilings[index] = 0;
          break;
        case 'cave': {
          const minRoof = Math.max(5, current);
          if (nextHeight < minRoof) {
            nextHeight = minRoof;
            grid.materials[index] = rockIndex;
          }
          const span = Math.max(2, Math.min(nextHeight - 2, Math.round(1 + strength)));
          grid.caveFloors![index] = 1;
          grid.caveCeilings![index] = Math.min(nextHeight - 1, 1 + span);
          break;
        }
        case 'flatten':
          nextHeight = Math.round(current + (brush.flattenHeight - current) * falloff);
          break;
        case 'smooth': {
          const average = neighbourhoodAverage(
            { ...grid, heights: originalHeights },
            x,
            z
          );
          nextHeight = Math.round(current + (average - current) * falloff);
          break;
        }
        case 'paint':
          grid.materials[index] = materialIndex;
          if (brush.material === 'water' && (!grid.waterLevel || grid.waterLevel <= 0)) {
            grid.waterLevel = Math.max(2.2, current);
          }
          break;
        case 'water':
          nextHeight = Math.max(1, Math.min(current, Math.round(2 - falloff)));
          grid.materials[index] = waterIndex;
          break;
        default:
          break;
      }
      grid.heights[index] = Math.min(
        TERRAIN_MAX_HEIGHT,
        Math.max(0, nextHeight)
      );
    }
  }

  return encodeTerrainGrid(grid);
}

/** Applies a radial brush via Rust/WASM kernel with TypeScript fallback. */
export function applyTerrainBrush(
  data: TerrainData,
  centreX: number,
  centreZ: number,
  brush: TerrainBrush
): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  if (applyTerrainBrushWasm(grid, centreX, centreZ, brush)) {
    return encodeTerrainGrid(grid);
  }
  return applyTerrainBrushTypeScript(data, centreX, centreZ, brush);
}

export function terrainStats(data: TerrainData): {
  cells: number;
  filled: number;
  maxHeight: number;
  quadsEstimate: number;
} {
  const grid = decodeTerrainGrid(data);
  if (!grid) return { cells: 0, filled: 0, maxHeight: 0, quadsEstimate: 0 };
  let filled = 0;
  let maxHeight = 0;
  for (const h of grid.heights) {
    if (h > 0) filled += 1;
    if (h > maxHeight) maxHeight = h;
  }
  return {
    cells: grid.width * grid.depth,
    filled,
    maxHeight,
    quadsEstimate: filled * 2
  };
}
