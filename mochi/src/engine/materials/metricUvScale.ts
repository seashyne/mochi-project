// World-space metric UV scaling for Three.js primitive geometries so PBR textures
// and procedural patterns tile cleanly at real-world scale on any part dimension
// (e.g., 80m x 1m x 80m floor, 16m x 4m wall, tall pillars) without stretching.

import * as THREE from 'three';
import type { StudioMaterial, StudioObject, StudioObjectType, StudioVec3 } from '../studio/types';
import { getMaterialSurfaceProfile } from './materialPresets';

export const DEFAULT_PBR_TILE_METERS = 3.2;
export const PROCEDURAL_TILE_METERS = 3.0;

const PATTERNED_PROCEDURAL_MATERIALS = new Set<StudioMaterial>([
  'wood',
  'wood_planks',
  'brick',
  'concrete',
  'cobblestone',
  'slate',
  'marble',
  'diamond_plate',
  'ice',
  'force_field'
]);

const SKIP_METRIC_UV_TYPES = new Set<StudioObjectType>([
  'terrain',
  'model',
  'agent',
  'tool',
  'light',
  'sound',
  'particle',
  'constraint',
  'folder',
  'script',
  'local_script',
  'module_script',
  'remote_event',
  'remote_function',
  'bindable_event',
  'proximity_prompt',
  'billboard_gui',
  'surface_gui',
  'highlight'
]);

export function hasTiledSurface(
  obj: Pick<
    StudioObject,
    | 'material'
    | 'materialTexture'
    | 'textureUrl'
    | 'normalTextureUrl'
    | 'roughnessTextureUrl'
    | 'metalnessTextureUrl'
    | 'aoTextureUrl'
  >
): boolean {
  if (
    obj.materialTexture ||
    obj.textureUrl ||
    obj.normalTextureUrl ||
    obj.roughnessTextureUrl ||
    obj.metalnessTextureUrl ||
    obj.aoTextureUrl
  ) {
    return true;
  }
  return Boolean(obj.material && PATTERNED_PROCEDURAL_MATERIALS.has(obj.material));
}

export function tileMetersForSurface(
  obj: Pick<
    StudioObject,
    | 'material'
    | 'materialTexture'
    | 'textureUrl'
    | 'normalTextureUrl'
    | 'roughnessTextureUrl'
    | 'metalnessTextureUrl'
    | 'aoTextureUrl'
  >
): number {
  if (obj.materialTexture) {
    return getMaterialSurfaceProfile(obj.materialTexture).tileMeters;
  }
  const hasPhotoPbr = Boolean(
    obj.textureUrl ||
      obj.normalTextureUrl ||
      obj.roughnessTextureUrl ||
      obj.metalnessTextureUrl ||
      obj.aoTextureUrl
  );
  return hasPhotoPbr ? DEFAULT_PBR_TILE_METERS : PROCEDURAL_TILE_METERS;
}

function scaleGeometryMetricUvs(
  geometry: THREE.BufferGeometry,
  scale: StudioVec3,
  objType: StudioObjectType,
  tileMeters: number
): void {
  const uvAttr = geometry.getAttribute('uv');
  const normAttr = geometry.getAttribute('normal');
  if (!uvAttr || !normAttr || uvAttr.itemSize < 2) return;

  const sx = Math.max(0.05, Math.abs(scale.x));
  const sy = Math.max(0.05, Math.abs(scale.y));
  const sz = Math.max(0.05, Math.abs(scale.z));
  const key = `${objType}:${sx.toFixed(3)}:${sy.toFixed(3)}:${sz.toFixed(3)}:${tileMeters.toFixed(2)}`;
  if (geometry.userData.__mochiUvKey === key) return;

  let baseUv = geometry.userData.__mochiBaseUv as Float32Array | undefined;
  if (!baseUv || baseUv.length !== uvAttr.count * 2) {
    baseUv = new Float32Array(uvAttr.count * 2);
    for (let i = 0; i < uvAttr.count; i++) {
      baseUv[i * 2] = uvAttr.getX(i);
      baseUv[i * 2 + 1] = uvAttr.getY(i);
    }
    geometry.userData.__mochiBaseUv = baseUv;
  }

  const invTile = 1 / Math.max(0.25, tileMeters);
  const isCyl = objType === 'cylinder' || objType === 'spawn' || objType === 'coin' || objType === 'jump_pad';
  const isSphere = objType === 'sphere';
  const circRepeats = Math.max(1, Math.round(Math.PI * (sx + sz) * 0.5 * invTile));
  const sphereVRepeats = Math.max(1, Math.round(Math.PI * sy * 0.5 * invTile));

  for (let i = 0; i < uvAttr.count; i++) {
    const bu = baseUv[i * 2];
    const bv = baseUv[i * 2 + 1];
    let uMul = 1;
    let vMul = 1;

    if (isSphere) {
      uMul = circRepeats;
      vMul = sphereVRepeats;
    } else if (isCyl) {
      const any = Math.abs(normAttr.getY(i));
      if (any >= 0.5) {
        uMul = Math.max(0.15, sx * invTile);
        vMul = Math.max(0.15, sz * invTile);
      } else {
        uMul = circRepeats;
        vMul = Math.max(0.15, sy * invTile);
      }
    } else {
      const anx = Math.abs(normAttr.getX(i));
      const any = Math.abs(normAttr.getY(i));
      const anz = Math.abs(normAttr.getZ(i));
      if (any >= anx && any >= anz) {
        uMul = Math.max(0.15, sx * invTile);
        vMul = Math.max(0.15, sz * invTile);
      } else if (anx >= anz) {
        uMul = Math.max(0.15, sz * invTile);
        vMul = Math.max(0.15, sy * invTile);
      } else {
        uMul = Math.max(0.15, sx * invTile);
        vMul = Math.max(0.15, sy * invTile);
      }
    }

    uvAttr.setXY(i, bu * uMul, bv * vMul);
  }

  uvAttr.needsUpdate = true;
  geometry.userData.__mochiUvKey = key;
}

/**
 * Applies scale-aware world-metre UV tiling to all primitive meshes under `root`
 * when the object uses a PBR texture or patterned procedural material.
 */
export function applyMetricUvScale(root: THREE.Object3D, obj: StudioObject): void {
  if (SKIP_METRIC_UV_TYPES.has(obj.type) || obj.csgMesh) return;
  if (!hasTiledSurface(obj)) return;
  const tile = tileMetersForSurface(obj);
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.name === 'TerrainWaterSurface') return;
    if (!child.geometry) return;
    scaleGeometryMetricUvs(child.geometry, obj.scale, obj.type, tile);
  });
}
