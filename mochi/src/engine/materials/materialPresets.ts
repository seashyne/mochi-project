// CC0 PBR material catalog extracted from access/Texture (ambientCG / Poly Haven
// 1K-4K JPG packs, downscaled to 512px). Pure data: no THREE.js import so the
// catalog can be validated in headless tests.

export interface MaterialMapPaths {
  color: string;
  normal?: string;
  roughness?: string;
}

export interface MaterialPreset {
  id: string;
  name: string;
  category: string;
  maps: MaterialMapPaths;
}

function pbrPreset(id: string, name: string, category: string): MaterialPreset {
  return {
    id,
    name,
    category,
    maps: {
      color: `/materials/${id}/color.jpg`,
      normal: `/materials/${id}/normal.jpg`,
      roughness: `/materials/${id}/roughness.jpg`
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
