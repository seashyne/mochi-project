// Zero-copy WASM kernel bridges for procedural open-world terrain chunk generation
// and radial brush sculpting. Falls back cleanly to TypeScript when WASM is unavailable.

import { getWasmKernel } from '../physics/wasmPhysics';
import {
  TERRAIN_MATERIALS,
  TERRAIN_TOOLS,
  type TerrainBiomeId,
  type TerrainBrush
} from './advancedTypes';
import type { TerrainGrid } from './terrainCodec';

export const BIOME_TO_CODE: Record<TerrainBiomeId, number> = {
  hills: 0,
  flat: 1,
  island: 2,
  river: 3,
  lake: 4,
  mountains: 5,
  dunes: 6,
  cavern: 7
};

/** Generates flat `cells * cells` height & material grids in Rust/WASM scratch memory. */
export function generateTerrainChunkWasm(
  startX: number,
  startZ: number,
  cells: number,
  step: number,
  biome: TerrainBiomeId,
  seed: number,
  waterLevel: number
): { heights: Uint8Array; materials: Uint8Array } | null {
  const kernel = getWasmKernel();
  if (!kernel?.generate_terrain_chunk || cells <= 0 || step <= 0) return null;

  const total = cells * cells;
  kernel.scratch_reset();
  const hPtr = kernel.scratch_alloc(total, 4);
  const mPtr = kernel.scratch_alloc(total, 4);

  const count = kernel.generate_terrain_chunk(
    startX | 0,
    startZ | 0,
    cells,
    step | 0,
    BIOME_TO_CODE[biome] ?? 0,
    seed | 0,
    waterLevel,
    hPtr,
    mPtr
  );
  if (count !== total) return null;

  const mem = kernel.memory.buffer;
  const heights = new Uint8Array(total);
  const materials = new Uint8Array(total);
  heights.set(new Uint8Array(mem, hPtr, total));
  materials.set(new Uint8Array(mem, mPtr, total));
  return { heights, materials };
}

/** Applies a radial brush stamp to a decoded TerrainGrid in place via Rust/WASM. */
export function applyTerrainBrushWasm(
  grid: TerrainGrid,
  centreX: number,
  centreZ: number,
  brush: TerrainBrush
): boolean {
  const kernel = getWasmKernel();
  if (!kernel?.apply_terrain_brush) return false;

  const toolCode = TERRAIN_TOOLS.indexOf(brush.tool);
  if (toolCode < 0) return false;

  const total = grid.width * grid.depth;
  if (total <= 0) return false;

  if (brush.tool === 'cave') {
    if (!grid.caveFloors) grid.caveFloors = new Uint8Array(total);
    if (!grid.caveCeilings) grid.caveCeilings = new Uint8Array(total);
  }
  if (brush.tool === 'water') {
    grid.waterLevel = Math.max(grid.waterLevel ?? 0, 2.4);
  }

  const hasCaves = Boolean(grid.caveFloors && grid.caveCeilings);
  const materialIndex = Math.max(0, TERRAIN_MATERIALS.indexOf(brush.material));

  kernel.scratch_reset();
  const hPtr = kernel.scratch_alloc(total, 4);
  const mPtr = kernel.scratch_alloc(total, 4);
  const cfPtr = hasCaves ? kernel.scratch_alloc(total, 4) : 0;
  const ccPtr = hasCaves ? kernel.scratch_alloc(total, 4) : 0;

  const mem = kernel.memory.buffer;
  new Uint8Array(mem, hPtr, total).set(grid.heights);
  new Uint8Array(mem, mPtr, total).set(grid.materials);
  if (hasCaves && grid.caveFloors && grid.caveCeilings) {
    new Uint8Array(mem, cfPtr, total).set(grid.caveFloors);
    new Uint8Array(mem, ccPtr, total).set(grid.caveCeilings);
  }

  const centreH =
    centreX >= 0 && centreZ >= 0 && centreX < grid.width && centreZ < grid.depth
      ? grid.heights[centreZ * grid.width + centreX]
      : 2;

  const count = kernel.apply_terrain_brush(
    hPtr,
    mPtr,
    cfPtr,
    ccPtr,
    grid.width,
    grid.depth,
    centreX | 0,
    centreZ | 0,
    toolCode | (brush.shape === 'box' ? 16 : brush.shape === 'cylinder' ? 32 : 0)
      | (brush.direction === 'up' ? 64 : brush.direction === 'down' ? 128 : 0)
      | (brush.tint && brush.tool === 'raise' ? 256 : 0)
      | (brush.source ? (TERRAIN_MATERIALS.indexOf(brush.source) + 1) << 9 : 0)
      | (brush.draw ? 8192 : 0) | (brush.opacity != null ? 16384 : 0),
    brush.radius | 0,
    (brush.tool === 'flatten' || brush.tool === 'smooth') ? brush.opacity ?? 1 : brush.strength,
    materialIndex,
    brush.flattenHeight
  );

  const afterMem = kernel.memory.buffer;
  grid.heights.set(new Uint8Array(afterMem, hPtr, total));
  grid.materials.set(new Uint8Array(afterMem, mPtr, total));
  if (hasCaves && grid.caveFloors && grid.caveCeilings) {
    grid.caveFloors.set(new Uint8Array(afterMem, cfPtr, total));
    grid.caveCeilings.set(new Uint8Array(afterMem, ccPtr, total));
  }
  if (count > 0 && brush.tool === 'paint' && brush.material === 'water' && (!grid.waterLevel || grid.waterLevel <= 0)) {
    grid.waterLevel = Math.max(2.2, centreH);
  }
  return true;
}
