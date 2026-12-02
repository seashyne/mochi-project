// Procedural Three.js mesh and material generator for Studio 3D objects
// Extracted to enforce Single Responsibility Principle and file length limits

import * as THREE from 'three';
import { StudioObject, StudioMaterial } from './types';
import { getMaterialTextureSet, getTextureSetFromUrl } from '../materials/materialTextures';
import { createTerrainData } from './terrainCodec';
import { buildTerrainGeometry, createTerrainMaterial } from './terrainMesh';
import { syncTerrainWaterSurface } from './terrainWaterAndPhysics';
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
    const mat = new THREE.MeshStandardMaterial({
      map: textures.map ?? undefined,
      normalMap: textures.normalMap ?? undefined,
      roughnessMap: textures.roughnessMap ?? undefined,
      metalnessMap: textures.metalnessMap ?? undefined,
      aoMap: textures.aoMap ?? undefined,
      color: textures.map ? new THREE.Color('#ffffff') : color.clone(),
      roughness: textures.roughnessMap ? 1.0 : 0.9,
      metalness: textures.metalnessMap ? 1.0 : 0.05,
      envMapIntensity: textures.metalnessMap ? 0.9 : 0.3
    });
    if (t > 0) {
      mat.transparent = true;
      mat.opacity = Math.max(0, Math.min(1, 1 - t));
      mat.depthWrite = mat.opacity >= 0.99;
    }
    return mat;
  }
  return buildProceduralStudioMaterial(color, matType ?? 'plastic', transparency, reflectance);
}

export function buildObjectMesh(obj: StudioObject): THREE.Object3D {
  const color = new THREE.Color(obj.color);

  const isGroupOnly = obj.type === 'model' || obj.type === 'folder' || obj.type === 'proximity_prompt'
    || obj.type === 'billboard_gui' || obj.type === 'surface_gui' || obj.type === 'highlight'
    || obj.type === 'module_script' || obj.type === 'remote_event' || obj.type === 'remote_function'
    || obj.type === 'bindable_event';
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

  mesh.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.name === 'TerrainWaterSurface') return;
    child.castShadow = castShadow;
    if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
    const mat = child.material;
    if (obj.type === 'terrain') {
      mat.color.set(0xffffff);
      return;
    }
    if (mat.vertexColors || obj.textureUrl || obj.materialTexture) {
      mat.color.set(0xffffff);
    } else if (obj.material === 'neon') {
      mat.color.set(obj.color).multiplyScalar(0.25);
      mat.emissive.set(obj.color);
    } else if (isForce) {
      mat.color.set(obj.color);
      mat.emissive.set(obj.color);
    } else {
      mat.color.set(obj.color);
      if (obj.type === 'hazard' && !obj.material) mat.emissive.set(obj.color);
    }
    mat.transparent = finalOpacity < 0.995;
    mat.opacity = finalOpacity;
    mat.depthWrite = finalOpacity >= 0.95;
    mat.needsUpdate = true;
  });
}
