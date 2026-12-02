// Helper utilities for runtimeMaterial: transparency clamping, batch key generation,
// and shared PBR texture resolution.

import * as THREE from 'three';
import type { StudioMaterial } from '../studio/types';
import {
  getMaterialTextureSet,
  getTextureSetFromUrl,
  type MaterialTextureSet
} from '../materials/materialTextures';

export interface MaterialChoice {
  material?: StudioMaterial;
  materialTexture?: string | null;
  textureUrl?: string | null;
  normalTextureUrl?: string | null;
  roughnessTextureUrl?: string | null;
  metalnessTextureUrl?: string | null;
  aoTextureUrl?: string | null;
  transparency?: number;
  reflectance?: number;
}

export function clampTransparency(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function isTransparentSurface(choice: MaterialChoice): boolean {
  return (
    clampTransparency(choice.transparency) > 0 ||
    choice.material === 'glass' ||
    choice.material === 'ice' ||
    choice.material === 'force_field'
  );
}

export function hasCustomMaps(choice: MaterialChoice): boolean {
  return Boolean(
    choice.textureUrl ||
    choice.normalTextureUrl ||
    choice.roughnessTextureUrl ||
    choice.metalnessTextureUrl ||
    choice.aoTextureUrl
  );
}

export function resolveRuntimeTextures(choice: MaterialChoice): MaterialTextureSet | null {
  if (hasCustomMaps(choice)) {
    return getTextureSetFromUrl(choice.textureUrl, '', {
      normalUrl: choice.normalTextureUrl,
      roughnessUrl: choice.roughnessTextureUrl,
      metalnessUrl: choice.metalnessTextureUrl,
      aoUrl: choice.aoTextureUrl
    });
  }
  return getMaterialTextureSet(choice.materialTexture);
}

export function applyTransparency(
  mat: THREE.MeshStandardMaterial,
  transparency?: number
): THREE.MeshStandardMaterial {
  const t = clampTransparency(transparency);
  if (t > 0) {
    const baseOpacity = mat.transparent ? mat.opacity : 1;
    mat.transparent = true;
    mat.opacity = Math.max(0, Math.min(1, baseOpacity * (1 - t)));
    mat.depthWrite = mat.opacity >= 0.95;
  }
  return mat;
}
