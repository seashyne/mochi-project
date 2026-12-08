// Procedural PBR-like surface textures and material factory for all 15 Studio Part materials.
// Generates cached sRGB albedo and linear bump CanvasTextures so Part color tint stays consistent
// across zoom distances without grazing sky-IBL washout or mipmap shimmer.

import * as THREE from 'three';
import type { StudioMaterial } from './types';
import { paintPattern, type ProceduralPattern } from './proceduralPatternPainter';

export interface StudioMaterialMeta {
  value: StudioMaterial;
  label: string;
  roughness: number;
  metalness: number;
  emissiveIntensity?: number;
  defaultOpacity?: number;
  pattern?: ProceduralPattern;
}

export const STUDIO_MATERIAL_CATALOG: StudioMaterialMeta[] = [
  { value: 'plastic', label: 'Plastic', roughness: 0.45, metalness: 0.08 },
  { value: 'smooth_plastic', label: 'Smooth Plastic', roughness: 0.22, metalness: 0.05 },
  { value: 'wood', label: 'Wood', roughness: 0.85, metalness: 0.0, pattern: 'wood' },
  { value: 'wood_planks', label: 'Wood Planks', roughness: 0.78, metalness: 0.04, pattern: 'planks' },
  { value: 'brick', label: 'Brick', roughness: 0.88, metalness: 0.02, pattern: 'brick' },
  { value: 'concrete', label: 'Concrete', roughness: 0.92, metalness: 0.02, pattern: 'concrete' },
  { value: 'cobblestone', label: 'Cobblestone', roughness: 0.9, metalness: 0.04, pattern: 'cobble' },
  { value: 'slate', label: 'Slate', roughness: 0.84, metalness: 0.06, pattern: 'slate' },
  { value: 'marble', label: 'Marble', roughness: 0.28, metalness: 0.08, pattern: 'marble' },
  { value: 'metal', label: 'Metal', roughness: 0.24, metalness: 0.92 },
  { value: 'diamond_plate', label: 'Diamond Plate', roughness: 0.34, metalness: 0.88, pattern: 'diamond' },
  { value: 'ice', label: 'Ice', roughness: 0.12, metalness: 0.1, defaultOpacity: 0.82, pattern: 'ice' },
  { value: 'glass', label: 'Glass', roughness: 0.08, metalness: 0.12, defaultOpacity: 0.5 },
  { value: 'neon', label: 'Neon', roughness: 0.18, metalness: 0.08, emissiveIntensity: 0.58 },
  { value: 'force_field', label: 'ForceField', roughness: 0.15, metalness: 0.2, emissiveIntensity: 0.75, defaultOpacity: 0.55, pattern: 'force' }
];

const META_BY_ID = new Map<StudioMaterial, StudioMaterialMeta>(
  STUDIO_MATERIAL_CATALOG.map((m) => [m.value, m])
);

const textureCache = new Map<string, THREE.CanvasTexture>();
const bumpTextureCache = new Map<string, THREE.CanvasTexture>();

function createCachedCanvasTexture(
  cache: Map<string, THREE.CanvasTexture>,
  pattern: ProceduralPattern,
  forBump: boolean
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const existing = cache.get(pattern);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintPattern(ctx, 256, pattern, forBump);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = forBump ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.needsUpdate = true;
  cache.set(pattern, tex);
  return tex;
}

export function getProceduralTexture(pattern: ProceduralPattern): THREE.CanvasTexture | null {
  return createCachedCanvasTexture(textureCache, pattern, false);
}

export function getProceduralBumpTexture(pattern: ProceduralPattern): THREE.CanvasTexture | null {
  return createCachedCanvasTexture(bumpTextureCache, pattern, true);
}

export function buildProceduralStudioMaterial(
  color: THREE.Color,
  matType: StudioMaterial = 'plastic',
  transparency?: number,
  reflectance?: number
): THREE.MeshStandardMaterial {
  const meta = META_BY_ID.get(matType) ?? STUDIO_MATERIAL_CATALOG[0];
  const refl = typeof reflectance === 'number' && Number.isFinite(reflectance)
    ? Math.max(0, Math.min(1, reflectance))
    : 0;
  const map = meta.pattern ? getProceduralTexture(meta.pattern) : null;
  const bumpMap = meta.pattern ? getProceduralBumpTexture(meta.pattern) : null;

  const finalMetalness = Math.min(1, Math.max(meta.metalness, refl * 0.9));
  const envMapIntensity = finalMetalness >= 0.5
    ? 0.95
    : matType === 'neon'
      ? 0.25
      : refl > 0
        ? 0.22 + refl * 0.75
        : meta.roughness >= 0.7
          ? 0.14
          : 0.22;

  const mat = new THREE.MeshStandardMaterial({
    color: matType === 'neon' ? color.clone().multiplyScalar(0.25) : color,
    ...(map ? { map, ...(bumpMap ? { bumpMap, bumpScale: 0.015 } : {}) } : {}),
    roughness: Math.max(0.04, meta.roughness * (1 - refl * 0.85)),
    metalness: finalMetalness,
    envMapIntensity,
    ...(meta.emissiveIntensity
      ? { emissive: color.clone(), emissiveIntensity: meta.emissiveIntensity }
      : {})
  });

  const userTrans = typeof transparency === 'number' && Number.isFinite(transparency)
    ? Math.max(0, Math.min(1, transparency))
    : 0;
  const baseOpacity = meta.defaultOpacity ?? 1;
  const finalOpacity = Math.max(0, Math.min(1, baseOpacity * (1 - userTrans)));
  if (finalOpacity < 0.995) {
    mat.transparent = true;
    mat.opacity = finalOpacity;
    mat.depthWrite = finalOpacity >= 0.95;
  }
  return mat;
}
