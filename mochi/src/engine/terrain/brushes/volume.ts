import { TERRAIN_MATERIALS, TERRAIN_MAX_HEIGHT, WATER_MATERIAL_INDEX, type TerrainBrush } from '../types';
import type { TerrainGrid } from '../data/codec';
import { bitsBetween, putSolid, seaAt, solidAt } from '../data/columns';

/** Change just the intersecting solid cells, keeping any overhangs above the brush. */
export function editVolumeBrush(grid: TerrainGrid, x: number, z: number, brush: TerrainBrush) {
  const radius = Math.min(32, Math.max(1, brush.radius));
  const tunnel = brush.tool === 'cave';
  const strength = Math.max(1, Math.min(8, brush.strength));
  const height = tunnel ? brush.planeHeight ?? 1 : brush.hitY ?? grid.heights[z * grid.width + x];
  const pitch = Math.tan((brush.planePitch ?? 0) * Math.PI / 180);
  const flatProfile = brush.shape === 'box' || brush.shape === 'cylinder';

  for (let row = Math.max(0, z - radius); row <= Math.min(grid.depth - 1, z + radius); row++) {
    const offset = brush.plane === 'manual' ? (row - z) * pitch * grid.cellSize / grid.voxelHeight : 0;
    const y = Math.round(height + offset);
    for (let col = Math.max(0, x - radius); col <= Math.min(grid.width - 1, x + radius); col++) {
      const index = row * grid.width + col;
      const distanceSq = (col - x) ** 2 + (row - z) ** 2;
      if (brush.shape !== 'box' && distanceSq > radius * radius) continue;
      if (brush.ignoreWater && (grid.materials[index] === WATER_MATERIAL_INDEX ||
        seaAt(grid, index) > grid.heights[index])) continue;

      const falloff = flatProfile ? 1 : Math.sqrt(1 - distanceSq / (radius * radius));
      if (!falloff) continue;
      const halfHeight = Math.max(1, Math.round(falloff * strength));
      let mask = solidAt(grid, index);
      if (tunnel) {
        const ceiling = Math.min(TERRAIN_MAX_HEIGHT, y + Math.max(2, halfHeight + 1));
        mask &= ~bitsBetween(y, ceiling);
      } else {
        const shape = bitsBetween(y - halfHeight, y + halfHeight);
        mask = brush.tool === 'lower' || brush.tool === 'erase' ? mask & ~shape : mask | shape;
      }
      putSolid(grid, index, mask);
      if (brush.tool === 'raise' && brush.tint && brush.material !== 'water') {
        grid.materials[index] = TERRAIN_MATERIALS.indexOf(brush.material);
      }
    }
  }
}
