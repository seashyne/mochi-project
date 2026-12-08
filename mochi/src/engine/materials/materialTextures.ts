// Lazily loads and caches PBR texture sets for Studio material presets. Textures
// are shared across every mesh using the same preset so a scene with hundreds of
// textured blocks still holds one GPU upload per map.

import * as THREE from 'three';
import { resolveMaterialUrl } from './materialPresets';
import { resolveAnyMaterialPreset } from './cdnMaterialCatalog';

export interface MaterialTextureSet {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  metalnessMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  heightMap?: THREE.Texture | null;
  presetId?: string;
  category?: string;
}

const cache = new Map<string, MaterialTextureSet>();
const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');

function loadTexture(path: string, assetBase: string, isColor: boolean): THREE.Texture | null {
  try {
    const texture = loader.load(resolveMaterialUrl(path, assetBase));
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.channel = 0;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 16;
    return texture;
  } catch {
    return null;
  }
}

export function getMaterialTextureSet(
  presetId: string | null | undefined,
  assetBase = ''
): MaterialTextureSet | null {
  const preset = resolveAnyMaterialPreset(presetId);
  if (!preset) return null;

  const key = `${assetBase}::${preset.id}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const set: MaterialTextureSet = {
    map: loadTexture(preset.maps.color, assetBase, true),
    normalMap: preset.maps.normal ? loadTexture(preset.maps.normal, assetBase, false) : null,
    roughnessMap: preset.maps.roughness
      ? loadTexture(preset.maps.roughness, assetBase, false)
      : null,
    metalnessMap: preset.maps.metalness ? loadTexture(preset.maps.metalness, assetBase, false) : null,
    aoMap: preset.maps.ao ? loadTexture(preset.maps.ao, assetBase, false) : null,
    heightMap: preset.maps.height ? loadTexture(preset.maps.height, assetBase, false) : null,
    presetId: preset.id,
    category: preset.category
  };
  cache.set(key, set);
  return set;
}

export interface CustomPbrMapUrls {
  normalUrl?: string | null;
  roughnessUrl?: string | null;
  metalnessUrl?: string | null;
  aoUrl?: string | null;
}

// Creator-uploaded textures resolve through their access id server-side, so the
// runtime only ever receives concrete URLs to load.
export function getTextureSetFromUrl(
  url: string | null | undefined,
  assetBase = '',
  extra?: CustomPbrMapUrls
): MaterialTextureSet | null {
  const cUrl = url || '';
  const nUrl = extra?.normalUrl || '';
  const rUrl = extra?.roughnessUrl || '';
  const mUrl = extra?.metalnessUrl || '';
  const aUrl = extra?.aoUrl || '';
  if (!cUrl && !nUrl && !rUrl && !mUrl && !aUrl) return null;
  const key = `upload::${assetBase}::${cUrl}::${nUrl}::${rUrl}::${mUrl}::${aUrl}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const map = cUrl ? loadTexture(cUrl, assetBase, true) : null;
  const normalMap = nUrl ? loadTexture(nUrl, assetBase, false) : null;
  const roughnessMap = rUrl ? loadTexture(rUrl, assetBase, false) : null;
  const metalnessMap = mUrl ? loadTexture(mUrl, assetBase, false) : null;
  const aoMap = aUrl ? loadTexture(aUrl, assetBase, false) : null;
  if (!map && !normalMap && !roughnessMap && !metalnessMap && !aoMap) return null;

  const set: MaterialTextureSet = { map, normalMap, roughnessMap, metalnessMap, aoMap };
  cache.set(key, set);
  return set;
}

export function clearMaterialTextureCache(): void {
  for (const set of cache.values()) {
    set.map?.dispose();
    set.normalMap?.dispose();
    set.roughnessMap?.dispose();
    set.metalnessMap?.dispose();
    set.aoMap?.dispose();
    set.heightMap?.dispose();
  }
  cache.clear();
}
