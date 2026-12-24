// Procedural Three.js mesh and material generator for Studio 3D objects
// Extracted to enforce Single Responsibility Principle and file length limits

import * as THREE from 'three';
import { StudioObject, StudioMaterial } from './types';
import { getMaterialTextureSet, getTextureSetFromUrl } from '../materials/materialTextures';
import { applyMetricUvScale } from '../materials/metricUvScale';
import { applyPbrDepthEnhancement } from '../materials/pbrDepthShader';
import { createTerrainData } from '../terrain/data/codec';
import { buildTerrainGeometry, createTerrainMaterial } from '../terrain/meshing/geometry';
import { syncTerrainWaterSurface } from '../terrain/water/surface';
import { buildLightObject } from './lightTypes';
import { buildCharacterRigMesh, buildToolStudioVisual } from './rigMeshBuilder';
import { buildProceduralStudioMaterial } from './proceduralMaterials';
import {
  buildEmitterMarker,
  buildJointMarker,
  buildPrimitiveMesh,
  buildSoundMarker
} from './studioPrimitiveMeshes';

export function createStudioMaterial(
  color: THREE.Color,
  matType?: StudioMaterial,
  texturePreset?: string | null,
  textureUrl?: string | null,
  transparency?: number,
  reflectance?: number,
  pbrMaps?: { normalUrl?: string | null; roughnessUrl?: string | null; metalnessUrl?: string | null; aoUrl?: string | null }
): THREE.Material {
  const hasCustom = Boolean(textureUrl || pbrMaps?.normalUrl || pbrMaps?.roughnessUrl || pbrMaps?.metalnessUrl || pbrMaps?.aoUrl);
  const textures = hasCustom
    ? getTextureSetFromUrl(textureUrl, '', pbrMaps)
    : getMaterialTextureSet(texturePreset);
  if (textures && (textures.map || textures.normalMap || textures.roughnessMap || textures.metalnessMap || textures.aoMap)) {
    const t = typeof transparency === 'number' && Number.isFinite(transparency)
      ? Math.max(0, Math.min(1, transparency))
      : 0;
    const refl = typeof reflectance === 'number' && Number.isFinite(reflectance)
      ? Math.max(0, Math.min(1, reflectance))
      : 0;
    const keepUntinted = Boolean(textures.map && !textureUrl);
    const isNeon = matType === 'neon';
    const isForce = matType === 'force_field';
    const isGlass = matType === 'glass';
    const isIce = matType === 'ice';
    const isMetal = matType === 'metal';
    const baseColor = keepUntinted
      ? new THREE.Color('#ffffff')
      : isNeon
        ? color.clone().multiplyScalar(0.25)
        : color.clone();
    const mat = new THREE.MeshStandardMaterial({
      ...(textures.map ? { map: textures.map } : {}),
      ...(textures.normalMap ? { normalMap: textures.normalMap, normalScale: new THREE.Vector2(1.25, 1.25) } : {}),
      ...(textures.roughnessMap ? { roughnessMap: textures.roughnessMap } : {}),
      ...(textures.metalnessMap ? { metalnessMap: textures.metalnessMap } : {}),
      ...(textures.aoMap ? { aoMap: textures.aoMap, aoMapIntensity: 1.15 } : {}),
      color: baseColor,
      roughness: textures.roughnessMap ? 1.0 : Math.max(0.04, (isMetal ? 0.24 : isGlass ? 0.08 : isIce ? 0.12 : 0.88) * (1 - refl * 0.85)),
      metalness: textures.metalnessMap ? 1.0 : Math.min(1, Math.max(isMetal ? 0.92 : isGlass ? 0.12 : 0.0, refl * 0.9)),
      envMapIntensity: textures.metalnessMap ? 0.9 : isMetal ? 0.95 : refl > 0 ? 0.22 + refl * 0.75 : 0.34,
      ...(isNeon ? { emissive: color.clone(), emissiveIntensity: 0.58 } : {}),
      ...(isForce ? { emissive: color.clone(), emissiveIntensity: 0.75 } : {})
    });
    applyPbrDepthEnhancement(mat, {
      presetId: textures.presetId ?? texturePreset,
      category: textures.category,
      heightMap: textures.heightMap,
      hasNormalMap: Boolean(textures.normalMap),
      hasAoMap: Boolean(textures.aoMap),
      isReflectiveOverride: isMetal || isGlass || isIce || refl > 0.1
    });
    const baseOpacity = isGlass ? 0.5 : isIce ? 0.82 : isForce ? 0.55 : 1;
    const finalOpacity = Math.max(0, Math.min(1, baseOpacity * (1 - t)));
    if (finalOpacity < 0.995) {
      mat.transparent = true;
      mat.opacity = finalOpacity;
      mat.depthWrite = finalOpacity >= 0.95;
    }
    return mat;
  }
  return buildProceduralStudioMaterial(color, matType ?? 'plastic', transparency, reflectance);
}

export function buildObjectMesh(obj: StudioObject): THREE.Object3D {
  const color = new THREE.Color(obj.color);

  const isGroupOnly = obj.type === 'model' || obj.type === 'folder' || obj.type === 'proximity_prompt'
    || obj.type === 'billboard_gui' || obj.type === 'surface_gui' || obj.type === 'highlight'
    || obj.type === 'script' || obj.type === 'local_script' || obj.type === 'module_script'
    || obj.type === 'remote_event' || obj.type === 'remote_function' || obj.type === 'bindable_event';
  if (isGroupOnly) return new THREE.Group();
  if (obj.type === 'tool') return buildToolStudioVisual(obj);
  if (obj.type === 'terrain') {
    const terrainData = obj.terrain ?? createTerrainData();
    if (terrainData.streaming?.enabled) return new THREE.Group();
    const mesh = new THREE.Mesh(buildTerrainGeometry(terrainData), createTerrainMaterial());
    syncTerrainWaterSurface(mesh, terrainData);
    return mesh;
  }
  if (obj.type === 'constraint') return buildJointMarker();
  if (obj.type === 'particle') return buildEmitterMarker(color);
  if (obj.type === 'sound') return buildSoundMarker(color);
  if (obj.type === 'light') return buildLightObject(obj.light, true);
  if (obj.type === 'agent') return buildCharacterRigMesh(obj);

  const baseMaterial = createStudioMaterial(
    color,
    obj.material,
    obj.materialTexture,
    obj.textureUrl,
    obj.transparency,
    obj.reflectance,
    {
      normalUrl: obj.normalTextureUrl,
      roughnessUrl: obj.roughnessTextureUrl,
      metalnessUrl: obj.metalnessTextureUrl,
      aoUrl: obj.aoTextureUrl
    }
  );
  const built = buildPrimitiveMesh(obj, color, baseMaterial);
  applyMetricUvScale(built, obj);
  const castShadow = obj.castShadow !== false;
  built.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = castShadow;
      child.receiveShadow = true;
    }
  });
  return built;
}

export function applyMeshAppearance(mesh: THREE.Object3D, obj: StudioObject): void {
  const inWorkspace = (obj.serviceId ?? 'workspace') === 'workspace';
  const isContainerOnly =
    obj.type === 'folder' ||
    obj.type === 'proximity_prompt' ||
    obj.type === 'billboard_gui' ||
    obj.type === 'surface_gui' ||
    obj.type === 'highlight' ||
    obj.type === 'script' ||
    obj.type === 'local_script' ||
    obj.type === 'module_script' ||
    obj.type === 'remote_event' ||
    obj.type === 'remote_function' ||
    obj.type === 'bindable_event';
  mesh.visible = inWorkspace && !isContainerOnly && obj.visible !== false;
  const castShadow = obj.castShadow !== false;
  mesh.castShadow = castShadow;
  const t = typeof obj.transparency === 'number' && Number.isFinite(obj.transparency)
    ? Math.max(0, Math.min(1, obj.transparency))
    : 0;
  const isGlass = obj.material === 'glass';
  const isIce = obj.material === 'ice';
  const isForce = obj.material === 'force_field';
  const baseOpacity = isGlass ? 0.5 : isIce ? 0.82 : isForce ? 0.55 : 1;
  const finalOpacity = Math.max(0, Math.min(1, baseOpacity * (1 - t)));
  applyMetricUvScale(mesh, obj);

  mesh.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.name === 'TerrainWaterSurface') return;
    child.castShadow = castShadow;
    if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
    const mat = child.material;
    if (obj.type === 'terrain') {
      mat.color.set(0xffffff);
      return;
    }
    if (mat.vertexColors || (obj.materialTexture && !obj.textureUrl && mat.map != null)) {
      mat.color.set(0xffffff);
    } else if (obj.material === 'neon') {
      mat.color.set(obj.color).multiplyScalar(0.25);
      mat.emissive.set(obj.color);
    } else if (isForce) {
      mat.color.set(obj.color);
      mat.emissive.set(obj.color);
    } else {
      mat.color.set(obj.color);
      if (obj.type === 'hazard' && (!obj.material || obj.material === 'plastic')) {
        mat.emissive.set(obj.color);
      }
    }
    mat.transparent = finalOpacity < 0.995;
    mat.opacity = finalOpacity;
    mat.depthWrite = finalOpacity >= 0.95;
    mat.needsUpdate = true;
  });
}
