import { RigidBody } from '../../physics';
import type { TerrainGrid } from '../data/codec';
import { hasAnyCaves, hasCaveCell } from '../data/caves';
import type { StudioObject } from '../../studio/types';

/** Builds suspended static box colliders for cave/tunnel overhang roofs [caveCeil, h]. */
export function buildCaveRoofBodies(obj: StudioObject, grid: TerrainGrid): RigidBody[] {
  if (!hasAnyCaves(grid)) return [];
  const sx = Math.max(0.05, obj.scale?.x ?? 1);
  const sy = Math.max(0.05, obj.scale?.y ?? 1);
  const sz = Math.max(0.05, obj.scale?.z ?? 1);
  const originX = -(grid.width * grid.cellSize) / 2;
  const originZ = -(grid.depth * grid.cellSize) / 2;
  const p = obj.position;
  const bodies: RigidBody[] = [];

  for (let z = 0; z < grid.depth; z++) {
    let x = 0;
    while (x < grid.width) {
      const idx = z * grid.width + x;
      if (!hasCaveCell(grid, idx)) {
        x += 1;
        continue;
      }
      const ceil = grid.caveCeilings![idx];
      const top = grid.heights[idx];
      let x1 = x + 1;
      while (
        x1 < grid.width &&
        hasCaveCell(grid, z * grid.width + x1) &&
        grid.caveCeilings![z * grid.width + x1] === ceil &&
        grid.heights[z * grid.width + x1] === top
      ) {
        x1 += 1;
      }
      const width = (x1 - x) * grid.cellSize * sx;
      const depth = grid.cellSize * sz;
      const slabHeight = (top - ceil) * grid.voxelHeight * sy;
      const centerY = ((ceil + top) / 2) * grid.voxelHeight * sy;
      bodies.push(
        new RigidBody({
          id: `terrain_${obj.id}_roof_${bodies.length}`,
          type: 'static',
          position: {
            x: p.x + (originX + ((x + x1) / 2) * grid.cellSize) * sx,
            y: p.y + centerY,
            z: p.z + (originZ + (z + 0.5) * grid.cellSize) * sz
          },
          shape: {
            type: 'box',
            halfExtents: { x: width / 2, y: slabHeight / 2, z: depth / 2 }
          },
          userData: { ownerId: obj.id, terrain: true, caveRoof: true }
        })
      );
      x = x1;
    }
  }
  return bodies;
}
