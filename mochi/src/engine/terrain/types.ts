import type { VolumeFields } from './data/columns';
import type { TerrainBrushOptions } from './brushes/options';
import type { TerrainStreamingConfig } from './streaming/config';
export type { TerrainStreamingConfig, TerrainStreamingStats } from './streaming/config';
export { DEFAULT_TERRAIN_STREAMING, normalizeTerrainStreaming } from './streaming/config';

export type TerrainMaterialId =
  | 'grass' | 'rock' | 'sand' | 'snow' | 'mud' | 'lava' | 'water'
  | 'dirt' | 'asphalt' | 'ice' | 'basalt';

export type TerrainBiomeId =
  | 'hills' | 'flat' | 'island' | 'river' | 'lake' | 'mountains' | 'dunes' | 'cavern';

export const TERRAIN_MATERIALS: TerrainMaterialId[] = [
  'grass', 'rock', 'sand', 'snow', 'mud', 'lava', 'water',
  'dirt', 'asphalt', 'ice', 'basalt'
];

// Material order is part of the saved map format.
export const WATER_MATERIAL_INDEX = TERRAIN_MATERIALS.indexOf('water');
export const SAND_MATERIAL_INDEX = TERRAIN_MATERIALS.indexOf('sand');

export const TERRAIN_MATERIAL_COLORS: Record<TerrainMaterialId, string> = {
  grass: '#4f9a4a', rock: '#7b7f88', sand: '#d9bd7a', snow: '#e8f1f7',
  mud: '#6b5137', lava: '#e2542a', water: '#2f7fc1', dirt: '#8b5a2b',
  asphalt: '#3b3f46', ice: '#99d9ea', basalt: '#2b2d34'
};

export const TERRAIN_MAX_WIDTH = 64;
export const TERRAIN_MAX_DEPTH = 64;
export const TERRAIN_MAX_HEIGHT = 32;

/** heights/materials/caveFloors/caveCeilings are RLE strings: "value*count" pairs. */
export interface TerrainData extends VolumeFields {
  width: number; depth: number; cellSize: number; voxelHeight: number;
  heights: string; materials: string;
  waterLevel?: number; waterWaveSpeed?: number; waterWaveHeight?: number;
  caveFloors?: string; caveCeilings?: string;
  streaming?: TerrainStreamingConfig;
}

export type TerrainTool = 'raise' | 'lower' | 'smooth' | 'flatten' | 'paint' | 'erase' | 'cave' | 'water';

export const TERRAIN_TOOLS: TerrainTool[] = ['raise', 'lower', 'smooth', 'flatten', 'paint', 'erase', 'cave', 'water'];

export interface TerrainBrush extends TerrainBrushOptions {
  /** Editor-only layer filter, never serialized in terrain data. */
  targetId?: string;
  tool: TerrainTool;
  radius: number;
  strength: number;
  material: TerrainMaterialId;
  flattenHeight: number;
}

export const DEFAULT_TERRAIN_BRUSH: TerrainBrush = {
  tool: 'raise',
  radius: 3,
  strength: 1,
  material: 'grass',
  flattenHeight: 2
};
