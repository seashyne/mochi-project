// Procedural terrain biomes (hills, flat ground, island + ocean, river valley,
// alpine lake, mountain peaks, desert dunes) and region fills (FillBall / FillBlock).

import {
  TERRAIN_MATERIALS,
  TERRAIN_MAX_DEPTH,
  TERRAIN_MAX_HEIGHT,
  TERRAIN_MAX_WIDTH,
  type TerrainBiomeId,
  type TerrainData,
  type TerrainMaterialId
} from './advancedTypes';
import { decodeTerrainGrid, encodeRle, encodeTerrainGrid } from './terrainCodec';
import {
  animateTerrainWater,
  resolveTerrainBrushHit,
  sampleTerrainWorld,
  syncTerrainWaterSurface,
  updateTerrainBrushCursor,
  type TerrainWorldSample
} from './terrainWaterAndPhysics';

export {
  animateTerrainWater,
  resolveTerrainBrushHit,
  sampleTerrainWorld,
  syncTerrainWaterSurface,
  updateTerrainBrushCursor,
  type TerrainWorldSample
};

export const TERRAIN_BIOMES: { id: TerrainBiomeId; label: string }[] = [
  { id: 'hills', label: 'Grass & Dirt Hills' },
  { id: 'flat', label: 'Flat Ground' },
  { id: 'island', label: 'Island & Ocean' },
  { id: 'river', label: 'River Valley' },
  { id: 'lake', label: 'Alpine Lake' },
  { id: 'mountains', label: 'Snow Mountains' },
  { id: 'dunes', label: 'Desert Oasis' },
  { id: 'cavern', label: 'Tunnel & Cavern' }
];

function matIdx(id: TerrainMaterialId): number {
  const idx = TERRAIN_MATERIALS.indexOf(id);
  return idx >= 0 ? idx : 0;
}

export function generateTerrainBiome(
  biome: TerrainBiomeId,
  width = 24,
  depth = 24,
  cellSize = 2,
  voxelHeight = 2,
  seed = 0
): TerrainData {
  const w = Math.min(TERRAIN_MAX_WIDTH, Math.max(4, Math.round(width)));
  const d = Math.min(TERRAIN_MAX_DEPTH, Math.max(4, Math.round(depth)));
  const heights = new Uint8Array(w * d);
  const materials = new Uint8Array(w * d);
  const caveFloors = biome === 'cavern' ? new Uint8Array(w * d) : undefined;
  const caveCeilings = biome === 'cavern' ? new Uint8Array(w * d) : undefined;
  let waterLevel = 0;

  const phase = (seed | 0) * 2.3999632297;
  const cx = (w - 1) / 2;
  const cz = (d - 1) / 2;
  const maxR = Math.max(1, Math.min(cx, cz));

  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const idx = z * w + x;
      const nx = (x - cx) / maxR;
      const nz = (z - cz) / maxR;
      const radial = Math.sqrt(nx * nx + nz * nz);
      const wave =
        Math.sin(x * 0.38 + phase) * Math.cos(z * 0.35 - phase) +
        0.5 * Math.sin((x + z) * 0.22 + phase);

      switch (biome) {
        case 'flat': {
          heights[idx] = 2;
          materials[idx] = matIdx('grass');
          break;
        }
        case 'island': {
          waterLevel = 1.65;
          const coast = 1.06 - radial * 1.21 + wave * 0.11;
          const dome = Math.max(0, coast);
          const h = Math.round(1 + dome * 6.1 + wave * Math.min(0.85, dome));
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped <= 1) materials[idx] = matIdx('water');
          else if (clamped === 2) materials[idx] = matIdx('sand');
          else if (clamped === 3 && wave < -0.55) materials[idx] = matIdx('dirt');
          else if (clamped >= 6) materials[idx] = matIdx('rock');
          else materials[idx] = matIdx('grass');
          break;
        }
        case 'river': {
          waterLevel = 2.2;
          const meander = Math.sin(z * 0.32 + phase) * 0.28;
          const distToRiver = Math.abs(nx - meander);
          const bank = Math.min(1, distToRiver * 2.4);
          const h = Math.round(1 + bank * 4.2 + Math.max(0, wave) * 1.1);
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped <= 1) materials[idx] = matIdx('water');
          else if (clamped === 2) materials[idx] = matIdx('mud');
          else if (clamped === 3) materials[idx] = matIdx('dirt');
          else if (clamped >= 6) materials[idx] = matIdx('rock');
          else materials[idx] = matIdx('grass');
          break;
        }
        case 'lake': {
          waterLevel = 2.8;
          const rim = Math.min(1.4, radial * 1.35);
          const h = Math.round(1 + rim * 5.0 + wave * 0.7);
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped <= 2) materials[idx] = matIdx('water');
          else if (clamped === 3) materials[idx] = matIdx('sand');
          else if (clamped === 4) materials[idx] = matIdx('dirt');
          else if (clamped >= 7) materials[idx] = matIdx('snow');
          else materials[idx] = matIdx('grass');
          break;
        }
        case 'mountains': {
          const ridge = Math.abs(Math.sin(x * 0.28 + z * 0.19 + phase)) * 4.5;
          const h = Math.round(2 + (1.2 - Math.min(1, radial * 0.7)) * 4 + ridge + wave);
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped >= 8) materials[idx] = matIdx('snow');
          else if (clamped >= 5) materials[idx] = matIdx('rock');
          else if (clamped === 4) materials[idx] = matIdx('dirt');
          else materials[idx] = matIdx('grass');
          break;
        }
        case 'dunes': {
          waterLevel = 1.6;
          const dune = Math.sin(x * 0.45 + Math.cos(z * 0.3 + phase) * 1.5) * 1.8;
          const oasis = radial < 0.32 ? -2.2 : 0;
          const h = Math.round(3 + dune + oasis);
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped <= 1) materials[idx] = matIdx('water');
          else if (clamped === 2 && radial < 0.45) materials[idx] = matIdx('grass');
          else if (clamped >= 5) materials[idx] = matIdx('rock');
          else materials[idx] = matIdx('sand');
          break;
        }
        case 'cavern': {
          const ridge = Math.max(0, 1.15 - Math.abs(nz) * 0.9) * 5.2;
          const h = Math.min(TERRAIN_MAX_HEIGHT, Math.max(2, Math.round(2 + ridge + wave * 0.6)));
          heights[idx] = h;
          materials[idx] = h >= 6 ? matIdx('rock') : h >= 4 ? matIdx('dirt') : matIdx('grass');
          if ((Math.abs(nx) < 0.24 || radial < 0.42) && h >= 5 && caveFloors && caveCeilings) {
            caveFloors[idx] = 1;
            caveCeilings[idx] = Math.min(h - 1, radial < 0.35 ? 4 : 3);
            materials[idx] = matIdx('basalt');
          }
          break;
        }
        case 'hills':
        default: {
          const h = Math.round(2 + (wave + 1.5) * 1.3);
          const clamped = Math.min(TERRAIN_MAX_HEIGHT, Math.max(1, h));
          heights[idx] = clamped;
          if (clamped >= 5) materials[idx] = matIdx('rock');
          else if (clamped === 2) materials[idx] = matIdx('dirt');
          else materials[idx] = matIdx('grass');
          break;
        }
      }
    }
  }

  return {
    width: w,
    depth: d,
    cellSize,
    voxelHeight,
    heights: encodeRle(heights),
    materials: encodeRle(materials),
    ...(waterLevel > 0 ? { waterLevel } : {}),
    ...(caveFloors && caveCeilings
      ? { caveFloors: encodeRle(caveFloors), caveCeilings: encodeRle(caveCeilings) }
      : {})
  };
}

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
  }
  if (material === 'water' && (!grid.waterLevel || grid.waterLevel <= 0)) {
    grid.waterLevel = 2.2;
  }
  return encodeTerrainGrid(grid);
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
  return encodeTerrainGrid(grid);
}
