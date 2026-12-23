import { MATERIAL_PRESETS } from '../../materials/materialPresets';
import type { TerrainGrid } from './codec';
import { SAND_MATERIAL_INDEX, TERRAIN_MATERIALS, WATER_MATERIAL_INDEX, type TerrainData } from '../types';

export interface VolumeFields {
  smooth?: boolean;
  /** RLE of 32-bit void masks inside columns, bottom cell at bit zero. */
  cuts?: string;
  /** RLE decimeters in voxel units, 0 inherits global sea, 1 is dry. */
  tides?: string;
  palette?: string[];
  textures?: string[];
  waterTint?: string;
  waterOpacity?: number;
  waterGloss?: number;
}

export const bitsBelow = (y: number) => y >= 32 ? 0xffffffff : y < 1 ? 0 : (2 ** Math.floor(y) - 1) >>> 0;
export const bitsBetween = (y: number, end: number) => (bitsBelow(end) & ~bitsBelow(y)) >>> 0;

export function solidAt(g: TerrainGrid, i: number) {
  const h = g.heights[i] - (g.materials[i] === WATER_MATERIAL_INDEX ? 1 : 0);
  const ceiling = g.caveCeilings?.[i] ?? 0;
  const oldVoid = ceiling && ceiling < h ? bitsBetween(g.caveFloors?.[i] ?? 0, ceiling) : 0;
  return (bitsBelow(h) & ~oldVoid & ~(g.cuts?.[i] ?? 0)) >>> 0;
}

export function putSolid(g: TerrainGrid, i: number, mask: number) {
  const h = 32 - Math.clz32(mask);
  if (g.materials[i] === WATER_MATERIAL_INDEX) g.materials[i] = SAND_MATERIAL_INDEX;
  g.heights[i] = h;
  if (g.caveFloors) g.caveFloors[i] = 0;
  if (g.caveCeilings) g.caveCeilings[i] = 0;
  const voids = (bitsBelow(h) & ~mask) >>> 0;
  if (voids || g.cuts) (g.cuts ??= new Uint32Array(g.heights.length))[i] = voids;
}

export function seaAt(g: TerrainGrid, i: number) {
  return g.tides?.[i] ? (g.tides[i] - 1) / 10 : g.waterLevel ?? 0;
}

export function decodeChannel(raw: unknown, count: number, max: number) {
  if (typeof raw !== 'string' || !raw || raw.length > count * 16) return;
  const out = new Uint32Array(count);
  let index = 0;
  for (const token of raw.split(',')) {
    const pair = /^(\d{1,10})\*(\d{1,4})$/.exec(token);
    if (!pair) return;
    const end = index + Number(pair[2]);
    if (end <= index || end > count || Number(pair[1]) > max) return;
    out.fill(Number(pair[1]), index, end);
    index = end;
  }
  return index === count ? out : undefined;
}

const hex = (raw: unknown): raw is string => typeof raw === 'string' && /^#[\da-f]{6}$/i.test(raw);
export function volumeSettings(data: Record<string, unknown>): Partial<TerrainData> {
  const out: Partial<TerrainData> = {};
  if (data.smooth === true) out.smooth = true;
  if (Array.isArray(data.palette) && data.palette.length === TERRAIN_MATERIALS.length && data.palette.every(hex)) {
    out.palette = [...data.palette];
  }
  if (Array.isArray(data.textures) && data.textures.length === TERRAIN_MATERIALS.length &&
      data.textures.every(id=>id==='' || MATERIAL_PRESETS.some(p=>p.id===id))) out.textures=[...data.textures];
  if (hex(data.waterTint)) out.waterTint = data.waterTint;
  for (const [key,min,max] of [['waterWaveHeight',0,1], ['waterWaveSpeed',0,8],
    ['waterOpacity',0.05,1], ['waterGloss',0,1]] as const) {
    const n = data[key];
    if (typeof n === 'number' && Number.isFinite(n)) out[key] = Math.max(min, Math.min(n, max));
  }
  return out;
}
