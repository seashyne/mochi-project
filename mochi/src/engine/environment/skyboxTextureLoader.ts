// Multi-format equirectangular skybox loader & cache.
// Supports HDR OpenEXR (.exr), Radiance HDR (.hdr), and creator-uploaded 360-degree
// equirectangular images (.jpg, .png, .webp) over cross-origin R2 CDN or access URLs.

import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { CustomSkyboxFormat } from './environmentTypes';

const textureCache = new Map<string, THREE.Texture>();

export function detectSkyboxFormat(url: string, explicit?: CustomSkyboxFormat): CustomSkyboxFormat {
  if (explicit) return explicit;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.exr')) return 'exr';
  if (clean.endsWith('.hdr')) return 'hdr';
  if (/\.(jpe?g|png|webp)$/.test(clean)) return 'image';
  return 'exr';
}

export async function loadSkyboxTexture(
  url: string,
  explicitFormat?: CustomSkyboxFormat
): Promise<THREE.Texture> {
  const format = detectSkyboxFormat(url, explicitFormat);
  const cacheKey = `${format}::${url}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  let texture: THREE.Texture;
  if (format === 'hdr') {
    const loader = new RGBELoader();
    loader.setCrossOrigin('anonymous');
    texture = await loader.loadAsync(url);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
  } else if (format === 'image') {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    texture = await loader.loadAsync(url);
    texture.colorSpace = THREE.SRGBColorSpace;
  } else {
    const loader = new EXRLoader();
    loader.setCrossOrigin('anonymous');
    texture = await loader.loadAsync(url);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
  }

  texture.mapping = THREE.EquirectangularReflectionMapping;
  textureCache.set(cacheKey, texture);
  return texture;
}

export function clearSkyboxTextureCache(): void {
  for (const texture of textureCache.values()) texture.dispose();
  textureCache.clear();
}
