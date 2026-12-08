// Materials for game geometry.
//
// Mirrors `studio/studioMeshBuilder.createStudioMaterial` and `proceduralMaterials.ts`
// so Studio, Playtest, and Player Runtime render matching surfaces and colors.

import * as THREE from 'three';
import { buildProceduralStudioMaterial } from '../studio/proceduralMaterials';
import type { MaterialTextureSet } from '../materials/materialTextures';
import { applyPbrDepthEnhancement } from '../materials/pbrDepthShader';
import {
  applyTransparency,
  clampTransparency,
  hasCustomMaps,
  isTransparentSurface,
  resolveRuntimeTextures,
  type MaterialChoice
} from './runtimeMaterialHelpers';

export { clampTransparency, isTransparentSurface };
export type { MaterialChoice };

type TextureResolver = (choice: MaterialChoice) => MaterialTextureSet | null;

let textureResolver: TextureResolver = resolveRuntimeTextures;

export function setRuntimeTextureResolver(next: TextureResolver | null): void {
  textureResolver = next ?? resolveRuntimeTextures;
}

/** What the object asks for beyond a flat colour. */
export function surfaceKey(choice: MaterialChoice & { color?: string }): string {
  const t = clampTransparency(choice.transparency);
  const tKey = t > 0 ? `:t${t.toFixed(2)}` : '';
  const r = typeof choice.reflectance === 'number' && choice.reflectance > 0 ? `:r${choice.reflectance.toFixed(2)}` : '';
  if (hasCustomMaps(choice)) {
    const pbr = [
      choice.textureUrl || '',
      choice.normalTextureUrl ? `n=${choice.normalTextureUrl}` : '',
      choice.roughnessTextureUrl ? `rg=${choice.roughnessTextureUrl}` : '',
      choice.metalnessTextureUrl ? `m=${choice.metalnessTextureUrl}` : '',
      choice.aoTextureUrl ? `ao=${choice.aoTextureUrl}` : ''
    ].filter(Boolean).join('|');
    return `tex:${pbr}${tKey}${r}`;
  }
  if (choice.materialTexture) return `preset:${choice.materialTexture}${tKey}${r}`;
  const material = choice.material ?? 'plastic';
  // Neon & ForceField bake the colour into emissive, so colour is part of the batch key.
  if (material === 'neon' || material === 'force_field') return `${material}:${choice.color ?? ''}${tKey}${r}`;
  return `${material}${tKey}${r}`;
}

/**
 * Builds the material for one object or one batch.
 *
 * `fallback` is the per-type default the runtime used before surfaces existed, so an
 * object that asks for nothing keeps exactly the look it had. `instanced` leaves the
 * colour white for instance colors to supply, except where the material bakes it.
 */
export function createRuntimeMaterial(
  choice: MaterialChoice,
  fallback: THREE.MeshStandardMaterialParameters,
  instanced: boolean,
  color?: THREE.Color
): THREE.Material {
  const textures = textureResolver(choice);

  const hasAnyMap = Boolean(
    textures && (textures.map || textures.normalMap || textures.roughnessMap || textures.metalnessMap || textures.aoMap)
  );
  if (hasAnyMap && textures) {
    const keepUntinted = Boolean(textures.map && !choice.textureUrl);
    const isNeon = choice.material === 'neon';
    const isForce = choice.material === 'force_field';
    const isGlass = choice.material === 'glass';
    const isIce = choice.material === 'ice';
    const isMetal = choice.material === 'metal';
    const refl = typeof choice.reflectance === 'number' && Number.isFinite(choice.reflectance)
      ? Math.max(0, Math.min(1, choice.reflectance))
      : 0;
    const resolvedColor = color ?? (fallback.color ? new THREE.Color(fallback.color) : new THREE.Color('#ffffff'));
    const matColor = keepUntinted
      ? 0xffffff
      : instanced
        ? (isNeon ? new THREE.Color(0.25, 0.25, 0.25) : 0xffffff)
        : (isNeon ? resolvedColor.clone().multiplyScalar(0.25) : resolvedColor);
    const baseOpacity = isGlass ? 0.5 : isIce ? 0.82 : isForce ? 0.55 : 1;
    const mat = new THREE.MeshStandardMaterial({
      ...(textures.map ? { map: textures.map } : {}),
      ...(textures.normalMap ? { normalMap: textures.normalMap, normalScale: new THREE.Vector2(1.25, 1.25) } : {}),
      ...(textures.roughnessMap ? { roughnessMap: textures.roughnessMap } : {}),
      ...(textures.metalnessMap ? { metalnessMap: textures.metalnessMap } : {}),
      ...(textures.aoMap ? { aoMap: textures.aoMap, aoMapIntensity: 1.15 } : {}),
      color: matColor,
      roughness: textures.roughnessMap ? 1.0 : Math.max(0.04, (isMetal ? 0.24 : isGlass ? 0.08 : isIce ? 0.12 : 0.88) * (1 - refl * 0.85)),
      metalness: textures.metalnessMap ? 1.0 : Math.min(1, Math.max(isMetal ? 0.92 : isGlass ? 0.12 : 0.0, refl * 0.9)),
      envMapIntensity: textures.metalnessMap ? 0.9 : isMetal ? 0.95 : refl > 0 ? 0.22 + refl * 0.75 : 0.34,
      ...(isNeon ? { emissive: resolvedColor.clone(), emissiveIntensity: 0.58 } : {}),
      ...(isForce ? { emissive: resolvedColor.clone(), emissiveIntensity: 0.75 } : {}),
      ...(baseOpacity < 0.995 ? { transparent: true, opacity: baseOpacity, depthWrite: baseOpacity >= 0.95 } : {})
    });
    applyPbrDepthEnhancement(mat, {
      presetId: textures.presetId ?? choice.materialTexture,
      category: textures.category,
      heightMap: textures.heightMap,
      hasNormalMap: Boolean(textures.normalMap),
      hasAoMap: Boolean(textures.aoMap),
      isReflectiveOverride: isMetal || isGlass || isIce || refl > 0.1
    });
    return applyTransparency(mat, choice.transparency);
  }

  const base: THREE.MeshStandardMaterialParameters = instanced
    ? { ...fallback, color: 0xffffff }
    : { ...fallback };

  switch (choice.material) {
    case 'neon': {
      const neonColor = color ?? (base.color ? new THREE.Color(base.color) : new THREE.Color('#ffffff'));
      return applyTransparency(
        new THREE.MeshStandardMaterial({
          ...base,
          color: instanced ? new THREE.Color(0.25, 0.25, 0.25) : neonColor.clone().multiplyScalar(0.25),
          roughness: 0.2,
          metalness: 0.1,
          envMapIntensity: 0.25,
          emissive: neonColor,
          emissiveIntensity: 0.58
        }),
        choice.transparency
      );
    }
    case 'plastic': {
      const refl = typeof choice.reflectance === 'number' && choice.reflectance > 0
        ? Math.max(0, Math.min(1, choice.reflectance))
        : 0;
      const mat = applyTransparency(
        new THREE.MeshStandardMaterial({
          ...base,
          roughness: 0.45,
          metalness: 0.08,
          envMapIntensity: 0.22 + refl * 0.75
        }),
        choice.transparency
      );
      if (refl > 0) {
        mat.roughness = Math.max(0.04, mat.roughness * (1 - refl * 0.85));
        mat.metalness = Math.min(1, Math.max(mat.metalness, refl * 0.9));
      }
      return mat;
    }
    case 'metal': {
      const refl = typeof choice.reflectance === 'number' && choice.reflectance > 0
        ? Math.max(0, Math.min(1, choice.reflectance))
        : 0;
      return applyTransparency(
        new THREE.MeshStandardMaterial({
          ...base,
          roughness: Math.max(0.04, 0.2 * (1 - refl * 0.85)),
          metalness: Math.min(1, Math.max(0.95, refl * 0.9)),
          envMapIntensity: 0.95
        }),
        choice.transparency
      );
    }
    case 'glass': {
      const refl = typeof choice.reflectance === 'number' && choice.reflectance > 0
        ? Math.max(0, Math.min(1, choice.reflectance))
        : 0;
      return applyTransparency(
        new THREE.MeshStandardMaterial({
          ...base,
          roughness: Math.max(0.04, 0.1 * (1 - refl * 0.85)),
          metalness: Math.min(1, Math.max(0.1, refl * 0.9)),
          envMapIntensity: 0.22 + refl * 0.75,
          transparent: true,
          opacity: 0.5,
          depthWrite: false
        }),
        choice.transparency
      );
    }
    case 'wood':
    case 'smooth_plastic':
    case 'wood_planks':
    case 'brick':
    case 'concrete':
    case 'cobblestone':
    case 'slate':
    case 'marble':
    case 'diamond_plate':
    case 'ice':
    case 'force_field': {
      const tint = instanced ? new THREE.Color('#ffffff') : (color ?? (base.color ? new THREE.Color(base.color) : new THREE.Color('#ffffff')));
      const mat = buildProceduralStudioMaterial(tint, choice.material, choice.transparency, choice.reflectance);
      if (choice.material === 'force_field' && instanced && color) mat.emissive.copy(color);
      return mat;
    }
    default: {
      const mat = applyTransparency(
        new THREE.MeshStandardMaterial({
          envMapIntensity: 0.22,
          ...base
        }),
        choice.transparency
      );
      if (typeof choice.reflectance === 'number' && choice.reflectance > 0) {
        const refl = Math.max(0, Math.min(1, choice.reflectance));
        mat.roughness = Math.max(0.04, mat.roughness * (1 - refl * 0.85));
        mat.metalness = Math.min(1, Math.max(mat.metalness, refl * 0.9));
      }
      return mat;
    }
  }
}
