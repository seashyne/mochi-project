import { bitsBetween, solidAt, putSolid } from './terrainVolumeData';
import { encodeEditedTerrain } from './terrainEdit';
import { decodeTerrainGrid } from './terrainCodec';
import { TERRAIN_MAX_HEIGHT, TERRAIN_MATERIALS, type TerrainData, type TerrainMaterialId } from './advancedTypes';
const matIdx=(m:TerrainMaterialId)=>Math.max(0,TERRAIN_MATERIALS.indexOf(m));

export function fillTerrainMaterial(
  data: TerrainData,
  material: TerrainMaterialId,
  heightOverride?: number
): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const m = matIdx(material);
  grid.materials.fill(m);
  if (typeof heightOverride === 'number' && Number.isFinite(heightOverride)) {
    const h = Math.min(TERRAIN_MAX_HEIGHT, Math.max(0, Math.round(heightOverride)));
    grid.heights.fill(h);
    grid.cuts=grid.caveCeilings=grid.caveFloors=undefined;
    if (!h) grid.tides=undefined;
  }
  if (material === 'water' && (!grid.waterLevel || grid.waterLevel <= 0)) {
    grid.waterLevel = 2.2;
  }
  return encodeEditedTerrain(data,grid);
}

export function fillTerrainRegion(
  data: TerrainData,
  options: {
    shape: 'ball' | 'block';
    localX: number;
    localY: number;
    localZ: number;
    radius?: number;
    sizeX?: number;
    sizeY?: number;
    sizeZ?: number;
    material: TerrainMaterialId | 'air';
  }
): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const halfW = -(grid.width * grid.cellSize) / 2;
  const halfD = -(grid.depth * grid.cellSize) / 2;
  const isAir = options.material === 'air';
  const m = isAir ? 0 : matIdx(options.material as TerrainMaterialId);

  for (let z = 0; z < grid.depth; z++) {
    const wz = halfD + (z + 0.5) * grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const wx = halfW + (x + 0.5) * grid.cellSize;
      const idx = z * grid.width + x;

      if ((data.smooth || data.cuts) && options.material!=='water') {
        const dx=Math.abs(wx-options.localX),dz=Math.abs(wz-options.localZ);
        const r=Math.max(.5,options.radius ?? 4);
        const ball=options.shape==='ball';
        if (ball ? dx*dx+dz*dz>r*r : dx>(options.sizeX ?? 4)/2 || dz>(options.sizeZ ?? 4)/2) continue;
        const sy=ball?Math.sqrt(Math.max(0,r*r-dx*dx-dz*dz)):(options.sizeY ?? 4)/2;
        const bits=bitsBetween(Math.floor((options.localY-sy)/grid.voxelHeight),Math.ceil((options.localY+sy)/grid.voxelHeight));
        const old=solidAt(grid,idx);
        putSolid(grid,idx,isAir?old&~bits:old|bits);
        if(!isAir && bits) grid.materials[idx]=m;
        continue;
      }
      if (options.shape === 'ball') {
        const r = Math.max(0.5, options.radius ?? 4);
        const dx = wx - options.localX;
        const dz = wz - options.localZ;
        const horizSq = dx * dx + dz * dz;
        if (horizSq > r * r) continue;
        const spanY = Math.sqrt(Math.max(0, r * r - horizSq));
        if (isAir) {
          const floorY = Math.max(0, options.localY - spanY);
          const targetH = Math.floor(floorY / grid.voxelHeight);
          grid.heights[idx] = Math.min(grid.heights[idx], Math.max(0, targetH));
        } else if (options.material === 'water') {
          const floorY = Math.max(0, options.localY - spanY);
          const floorH = Math.max(1, Math.floor(floorY / grid.voxelHeight));
          grid.heights[idx] = Math.min(grid.heights[idx], floorH);
          grid.materials[idx] = m;
          const topLevel = Math.min(TERRAIN_MAX_HEIGHT, Math.max(2.2, (options.localY + spanY) / grid.voxelHeight));
          grid.waterLevel = Math.max(grid.waterLevel ?? 0, Number(topLevel.toFixed(2)));
        } else {
          const topY = Math.max(grid.voxelHeight, options.localY + spanY);
          const targetH = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, Math.round(topY / grid.voxelHeight)));
          grid.heights[idx] = Math.max(grid.heights[idx], targetH);
          grid.materials[idx] = m;
        }
      } else {
        const hx = Math.max(0.5, (options.sizeX ?? 4) / 2);
        const hy = Math.max(0.5, (options.sizeY ?? 4) / 2);
        const hz = Math.max(0.5, (options.sizeZ ?? 4) / 2);
        if (Math.abs(wx - options.localX) > hx || Math.abs(wz - options.localZ) > hz) continue;
        if (isAir) {
          const floorY = Math.max(0, options.localY - hy);
          grid.heights[idx] = Math.min(grid.heights[idx], Math.floor(floorY / grid.voxelHeight));
        } else if (options.material === 'water') {
          const floorY = Math.max(0, options.localY - hy);
          grid.heights[idx] = Math.min(grid.heights[idx], Math.max(1, Math.floor(floorY / grid.voxelHeight)));
          grid.materials[idx] = m;
          const topLevel = Math.min(TERRAIN_MAX_HEIGHT, Math.max(2.2, (options.localY + hy) / grid.voxelHeight));
          grid.waterLevel = Math.max(grid.waterLevel ?? 0, Number(topLevel.toFixed(2)));
        } else {
          const topY = Math.max(grid.voxelHeight, options.localY + hy);
          grid.heights[idx] = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, Math.round(topY / grid.voxelHeight)));
          grid.materials[idx] = m;
        }
      }
    }
  }
  if (options.material === 'water' && (!grid.waterLevel || grid.waterLevel <= 0)) {
    grid.waterLevel = 2.2;
  }
  return encodeEditedTerrain(data,grid);
}
