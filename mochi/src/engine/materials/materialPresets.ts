// CC0 PBR material catalog extracted from access/Texture (ambientCG / Poly Haven
// 1K-4K JPG packs, downscaled to 512px). Pure data: no THREE.js import so the
// catalog can be validated in headless tests.

export interface MaterialMapPaths {
  color: string;
  normal?: string;
  roughness?: string;
  height?: string;
  ao?: string;
  metalness?: string;
}

export interface MaterialSurfaceProfile {
  tileMeters: number;
  normalStrength: number;
  parallaxScale: number;
  cavityStrength: number;
  macroVariation: number;
  aoIntensity: number;
  minRoughness: number;
}

export interface MaterialPreset {
  id: string;
  name: string;
  category: string;
  maps: MaterialMapPaths;
}

const METALNESS_PRESETS = new Set(['metal_plate', 'diamond_plate', 'painted_metal', 'wood_planks']);

function pbrPreset(id: string, name: string, category: string): MaterialPreset {
  return {
    id,
    name,
    category,
    maps: {
      color: `/materials/${id}/color.jpg`,
      normal: `/materials/${id}/normal.jpg`,
      roughness: `/materials/${id}/roughness.jpg`,
      height: `/materials/${id}/height.jpg`,
      ao: `/materials/${id}/ao.jpg`,
      ...(METALNESS_PRESETS.has(id) ? { metalness: `/materials/${id}/metalness.jpg` } : {})
    }
  };
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  pbrPreset('brick_red', 'Red Brick', 'masonry'),
  pbrPreset('concrete_plain', 'Plain Concrete', 'concrete'),
  pbrPreset('wood_planks', 'Wood Planks', 'wood'),
  pbrPreset('metal_plate', 'Metal Plate', 'metal'),
  pbrPreset('diamond_plate', 'Diamond Plate', 'metal'),
  pbrPreset('grass_field', 'Grass Field', 'nature'),
  pbrPreset('stone_paving', 'Stone Paving', 'stone'),
  pbrPreset('marble_white', 'White Marble', 'stone'),
  pbrPreset('lava_flow', 'Lava Flow', 'nature'),
  pbrPreset('fabric_weave', 'Woven Fabric', 'fabric'),
  pbrPreset('wood_grain', 'Natural Wood', 'wood'),
  pbrPreset('wood_floor', 'Wood Floor', 'wood'),
  pbrPreset('granite_rock', 'Granite', 'stone'),
  pbrPreset('slate_rock', 'Slate Rock', 'stone'),
  pbrPreset('gravel_pebble', 'Gravel', 'stone'),
  pbrPreset('snow_fresh', 'Fresh Snow', 'nature'),
  pbrPreset('dirt_ground', 'Dirt Ground', 'nature'),
  pbrPreset('moss_forest', 'Forest Moss', 'nature'),
  pbrPreset('asphalt_road', 'Asphalt Road', 'concrete'),
  pbrPreset('ceramic_tiles', 'Ceramic Tiles', 'masonry'),
  pbrPreset('plaster_wall', 'Plaster Wall', 'masonry'),
  pbrPreset('painted_metal', 'Painted Metal', 'metal'),
  pbrPreset('carpet_soft', 'Soft Carpet', 'fabric'),
  pbrPreset('leather_brown', 'Brown Leather', 'fabric')
];

export const MATERIAL_PRESET_IDS: string[] = MATERIAL_PRESETS.map((preset) => preset.id);

const VALID_CDN_MATERIAL_ID = /^cdn:[a-z0-9][a-z0-9_-]{1,63}$/;

export function isValidMaterialId(id: string | null | undefined): boolean {
  if (!id) return false;
  if (VALID_CDN_MATERIAL_ID.test(id)) return true;
  return MATERIAL_PRESETS.some((preset) => preset.id === id);
}

export function getMaterialPreset(id: string | null | undefined): MaterialPreset | null {
  if (!id) return null;
  return MATERIAL_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function resolveMaterialUrl(path: string, assetBase = ''): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const base = assetBase.replace(/\/+$/, '');
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

const DEFAULT_SURFACE_PROFILE: MaterialSurfaceProfile = {
  tileMeters: 3.2,
  normalStrength: 1.25,
  parallaxScale: 0.028,
  cavityStrength: 0.34,
  macroVariation: 0.1,
  aoIntensity: 1.15,
  minRoughness: 0.18
};

const CATEGORY_SURFACE_PROFILES: Record<string, Partial<MaterialSurfaceProfile>> = {
  nature: { tileMeters: 3.2, normalStrength: 1.4, parallaxScale: 0.038, cavityStrength: 0.42, macroVariation: 0.16, aoIntensity: 1.25, minRoughness: 0.74 },
  stone: { tileMeters: 3.0, normalStrength: 1.5, parallaxScale: 0.044, cavityStrength: 0.42, macroVariation: 0.13, aoIntensity: 1.25, minRoughness: 0.56 },
  masonry: { tileMeters: 2.4, normalStrength: 1.45, parallaxScale: 0.042, cavityStrength: 0.4, macroVariation: 0.08, aoIntensity: 1.2, minRoughness: 0.62 },
  concrete: { tileMeters: 3.4, normalStrength: 1.2, parallaxScale: 0.024, cavityStrength: 0.3, macroVariation: 0.14, aoIntensity: 1.15, minRoughness: 0.68 },
  wood: { tileMeters: 2.6, normalStrength: 1.35, parallaxScale: 0.032, cavityStrength: 0.36, macroVariation: 0.08, aoIntensity: 1.15, minRoughness: 0.48 },
  metal: { tileMeters: 2.2, normalStrength: 1.15, parallaxScale: 0.024, cavityStrength: 0.28, macroVariation: 0.04, aoIntensity: 1.1, minRoughness: 0.18 },
  fabric: { tileMeters: 1.8, normalStrength: 1.35, parallaxScale: 0.026, cavityStrength: 0.34, macroVariation: 0.06, aoIntensity: 1.15, minRoughness: 0.74 },
  road: { tileMeters: 3.4, normalStrength: 1.25, parallaxScale: 0.024, cavityStrength: 0.32, macroVariation: 0.14, aoIntensity: 1.15, minRoughness: 0.68 },
  wall: { tileMeters: 2.6, normalStrength: 1.35, parallaxScale: 0.034, cavityStrength: 0.36, macroVariation: 0.08, aoIntensity: 1.15, minRoughness: 0.62 }
};

const PRESET_SURFACE_OVERRIDES: Record<string, Partial<MaterialSurfaceProfile>> = {
  grass_field: { tileMeters: 3.0, normalStrength: 1.45, parallaxScale: 0.04, cavityStrength: 0.44, macroVariation: 0.17, aoIntensity: 1.3, minRoughness: 0.8 },
  moss_forest: { tileMeters: 2.8, normalStrength: 1.5, parallaxScale: 0.044, cavityStrength: 0.45, macroVariation: 0.17, aoIntensity: 1.3, minRoughness: 0.8 },
  dirt_ground: { tileMeters: 3.2, normalStrength: 1.45, parallaxScale: 0.04, cavityStrength: 0.42, macroVariation: 0.16, aoIntensity: 1.25, minRoughness: 0.78 },
  snow_fresh: { tileMeters: 3.4, normalStrength: 1.15, parallaxScale: 0.03, cavityStrength: 0.26, macroVariation: 0.1, aoIntensity: 1.05, minRoughness: 0.76 },
  lava_flow: { tileMeters: 3.4, normalStrength: 1.6, parallaxScale: 0.05, cavityStrength: 0.38, macroVariation: 0.12, aoIntensity: 1.1, minRoughness: 0.42 },
  brick_red: { tileMeters: 2.4, normalStrength: 1.55, parallaxScale: 0.046, cavityStrength: 0.46, macroVariation: 0.08, aoIntensity: 1.25, minRoughness: 0.66 },
  stone_paving: { tileMeters: 2.8, normalStrength: 1.6, parallaxScale: 0.05, cavityStrength: 0.48, macroVariation: 0.12, aoIntensity: 1.3, minRoughness: 0.62 },
  slate_rock: { tileMeters: 3.0, normalStrength: 1.6, parallaxScale: 0.048, cavityStrength: 0.45, macroVariation: 0.14, aoIntensity: 1.25, minRoughness: 0.6 },
  gravel_pebble: { tileMeters: 2.6, normalStrength: 1.55, parallaxScale: 0.046, cavityStrength: 0.46, macroVariation: 0.14, aoIntensity: 1.3, minRoughness: 0.68 },
  marble_white: { tileMeters: 3.2, normalStrength: 0.55, parallaxScale: 0.0, cavityStrength: 0.12, macroVariation: 0.05, aoIntensity: 0.85, minRoughness: 0.12 },
  ceramic_tiles: { tileMeters: 2.0, normalStrength: 1.3, parallaxScale: 0.028, cavityStrength: 0.34, macroVariation: 0.03, aoIntensity: 1.15, minRoughness: 0.2 },
  wood_floor: { tileMeters: 2.6, normalStrength: 1.15, parallaxScale: 0.022, cavityStrength: 0.28, macroVariation: 0.06, aoIntensity: 1.1, minRoughness: 0.32 },
  leather_brown: { tileMeters: 1.6, normalStrength: 1.2, parallaxScale: 0.02, cavityStrength: 0.26, macroVariation: 0.05, aoIntensity: 1.05, minRoughness: 0.38 }
};

export function getMaterialSurfaceProfile(
  presetId: string | null | undefined,
  categoryHint?: string | null
): MaterialSurfaceProfile {
  const preset = getMaterialPreset(presetId);
  const category = (preset?.category ?? categoryHint ?? '').toLowerCase();
  const catPatch = CATEGORY_SURFACE_PROFILES[category] ?? {};
  const idPatch = presetId ? (PRESET_SURFACE_OVERRIDES[presetId] ?? {}) : {};
  return { ...DEFAULT_SURFACE_PROFILE, ...catPatch, ...idPatch };
}
