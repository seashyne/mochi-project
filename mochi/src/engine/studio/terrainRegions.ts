import { TERRAIN_MATERIALS, type TerrainData, type TerrainMaterialId } from './advancedTypes';
import type { TerrainRect } from './terrainBrushOptions';
import { decodeTerrainGrid, type TerrainGrid } from './terrainCodec';
import { encodeEditedTerrain } from './terrainEdit';

export function clampRect(data: Pick<TerrainData, 'width' | 'depth'>, rect?: TerrainRect): TerrainRect {
  const x = Math.min(data.width - 1, Math.max(0, Math.round(rect?.x ?? 0)));
  const z = Math.min(data.depth - 1, Math.max(0, Math.round(rect?.z ?? 0)));
  return { x, z, width: Math.min(data.width - x, Math.max(1, Math.round(rect?.width ?? data.width))),
    depth: Math.min(data.depth - z, Math.max(1, Math.round(rect?.depth ?? data.depth))) };
}

const channels = ['heights', 'materials', 'caveFloors', 'caveCeilings', 'cuts', 'tides'] as const;

export type Clip = TerrainGrid & { bottom?: number; top?: number };
export function copyRegion(data: TerrainData, rect: TerrainRect): Clip | null {
  const grid = decodeTerrainGrid(data);
  if (!grid) return null;
  const { x, z, width, depth } = clampRect(data, rect);
  const copy = { ...grid, width, depth };
  for (const key of channels) {
    const source = grid[key];
    if (!source) continue;
    const target = key === "cuts" || key === "tides" ? new Uint32Array(width * depth) : new Uint8Array(width * depth);
    for (let i = 0; i < depth; i++) {
      const start = (z + i) * data.width + x;
      target.set(source.subarray(start, start + width), i * width);
    }
    Object.assign(copy, { [key]: target });
  }
  return copy;
}

type Edit =
  | { kind: 'fill'; material: TerrainMaterialId; source?: TerrainMaterialId; height?: number }
  | { kind: 'delete' }
  | { kind: 'paste'; clip: TerrainGrid; turns: number; merge: boolean; clear?: TerrainRect; offset?: number; preserveSea?: boolean };

function clear(grid: TerrainGrid, rect: TerrainRect) {
  const area = clampRect(grid, rect);
  for (let z = area.z; z < area.z + area.depth; z++) {
    const i = z * grid.width + area.x;
    for (const key of channels) grid[key]?.fill(0, i, i + area.width);
  }
}

/** One immutable document edit, even for an overlapping move. All dimensions are in cells. */
export function editRegion(data: TerrainData, rect: TerrainRect, op: Edit): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  const { x, z, width, depth } = clampRect(grid, rect);
  if (op.kind === 'delete') {
    clear(grid, rect);
    return encodeEditedTerrain(data, grid);
  }
  if (op.kind === 'paste') {
    if (op.clear) clear(grid, op.clear);
    if (op.clip.cuts) grid.cuts ??= new Uint32Array(grid.heights.length);
    if (op.clip.tides) grid.tides ??= new Uint32Array(grid.heights.length);
    if (op.clip.caveFloors) {
      grid.caveFloors ??= new Uint8Array(grid.heights.length);
      grid.caveCeilings ??= new Uint8Array(grid.heights.length);
    }
  }
  let water = false;
  const material = op.kind === 'fill' ? TERRAIN_MATERIALS.indexOf(op.material) : 0;
  for (let row = 0; row < depth; row++) {
    for (let col = 0; col < width; col++) {
      const i = (z + row) * grid.width + x + col;
      if (op.kind === 'fill') {
        if (op.source && TERRAIN_MATERIALS[grid.materials[i]] !== op.source) continue;
        if (op.height != null) {
          grid.heights[i] = Math.min(32, Math.max(1, Math.round(op.height)));
          if (grid.cuts) grid.cuts[i] = 0;
          if (grid.caveFloors) grid.caveFloors[i] = 0;
          if (grid.caveCeilings) grid.caveCeilings[i] = 0;
        }
        if (!grid.heights[i]) continue;
        grid.materials[i] = material;
      } else {
        const { clip, turns } = op;
        const u = (col + 0.5) / width, v = (row + 0.5) / depth;
        const a = turns === 1 ? v : turns === 2 ? 1 - u : turns === 3 ? 1 - v : u;
        const b = turns === 1 ? 1 - u : turns === 2 ? 1 - v : turns === 3 ? u : v;
        const j = Math.floor(b * clip.depth) * clip.width + Math.floor(a * clip.width);
        if (op.merge && clip.heights[j] === 0) continue;
        for (const key of channels) {
          const target = grid[key];
          if (!target) continue;
          const v = clip[key]?.[j] ?? 0;
          target[i] = key === 'materials' || key === 'cuts' || key === 'tides' || v === 0 ? v : Math.max(0, Math.min(32, v + (op.offset ?? 0)));
        }
      }
      if (TERRAIN_MATERIALS[grid.materials[i]] === 'water') water = true;
    }
  }
  if (water && !grid.waterLevel && !(op.kind === 'paste' && op.preserveSea)) grid.waterLevel = op.kind === 'paste' ? op.clip.waterLevel || 2.4 : 2.4;
  return encodeEditedTerrain(data, grid);
}

/** Painted water has its own depth even at sea level zero. Restore its bed. */
export function drainLayer(data: TerrainData): TerrainData {
  const grid = decodeTerrainGrid(data);
  if (!grid) return data;
  grid.waterLevel = 0;
  grid.tides = undefined;
  const water = TERRAIN_MATERIALS.indexOf('water');
  const sand = TERRAIN_MATERIALS.indexOf('sand');
  for (let i = grid.materials.indexOf(water); i >= 0; i = grid.materials.indexOf(water, i + 1)) {
    grid.materials[i] = sand;
    grid.heights[i] = Math.max(0, grid.heights[i] - 1);
  }
  return encodeEditedTerrain(data, grid);
}

/** Stamp a biome or raster locally. The destination owns the sea level and dimensions. */
export function replaceRegion(data: TerrainData, rect: TerrainRect, generated: TerrainData) {
  const clip = decodeTerrainGrid(generated);
  if (!clip) return data;
  return editRegion(data, rect, { kind: 'paste', clip, turns: 0, merge: false, preserveSea: true });
}
