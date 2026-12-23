import * as THREE from 'three';
import type { TerrainData } from '../../terrain/types';
import { decodeTerrainGrid, terrainCellAt, terrainOrigin } from '../../terrain/data/codec';

export function resolveTerrainBrushHit(
  entryMesh: THREE.Object3D,
  data: TerrainData,
  worldPoint: THREE.Vector3
): { height: number; cellX: number; cellZ: number; worldX: number; worldY: number; worldZ: number; cellSize: number } | null {
  const grid = decodeTerrainGrid(data);
  if (!grid) return null;
  const local = entryMesh.worldToLocal(worldPoint.clone());
  const cell = terrainCellAt(grid, local);
  if (!cell) return null;
  const origin = terrainOrigin(grid);
  const h = grid.heights[cell.z * grid.width + cell.x];
  const worldCenter = entryMesh.localToWorld(
    new THREE.Vector3(origin.x + (cell.x + 0.5) * grid.cellSize, h * grid.voxelHeight, origin.z + (cell.z + 0.5) * grid.cellSize)
  );
  return {
    cellX: cell.x, cellZ: cell.z, height: local.y/grid.voxelHeight,
    worldX: worldCenter.x, worldY: worldCenter.y, worldZ: worldCenter.z,
    cellSize: grid.cellSize * Math.max(0.1, entryMesh.scale.x)
  };
}
