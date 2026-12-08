// Pure helpers for HDR IBL scaling, solar direction, and texel-snapped shadow frustums.

import * as THREE from 'three';
import type { CustomSkyboxFormat } from './environmentTypes';

const iblScaleCache = new WeakMap<THREE.Texture, number>();

export const DEFAULT_SHADOW_HALF_EXTENT = 65;
export const MIN_SHADOW_HALF_EXTENT = 32;
export const MAX_SHADOW_HALF_EXTENT = 160;
export const SUN_LIGHT_DISTANCE = 100;

/** Deterministic HDR skybox IBL & background normalization from upper-hemisphere average luminance. */
export function computeHdrIblScale(texture: THREE.Texture, format?: CustomSkyboxFormat): number {
  if (format === 'image') return 1;
  const cached = iblScaleCache.get(texture);
  if (cached !== undefined) return cached;

  const img = (texture.image ?? texture) as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
  const data = img?.data;
  const width = img?.width ?? 0;
  const height = img?.height ?? 0;
  if (!data || width <= 0 || height <= 0) return 1;

  const isHalf = texture.type === THREE.HalfFloatType || data instanceof Uint16Array;
  const isFloat = texture.type === THREE.FloatType || data instanceof Float32Array;
  if (!isHalf && !isFloat) return 1;

  const channels = Math.floor(data.length / (width * height));
  if (channels < 3) return 1;

  const yStart = texture.flipY ? 0 : Math.floor(height / 2);
  const yEnd = texture.flipY ? Math.floor(height / 2) : height;
  const stride = Math.max(1, Math.floor(width / 1024));
  let sum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const idx = (y * width + x) * channels;
      const r = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx]) : data[idx];
      const g = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx + 1]) : data[idx + 1];
      const b = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx + 2]) : data[idx + 2];
      const lum = Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b);
      if (Number.isFinite(lum)) { sum += lum; count++; }
    }
  }

  const upperAvgLum = count > 0 ? sum / count : 0;
  const scale = upperAvgLum > 0.45 ? Math.max(0.24, Math.min(1, 0.42 / upperAvgLum)) : 1;
  iblScaleCache.set(texture, scale);
  return scale;
}

export function sunDirection(azimuthDeg: number, elevationDeg: number): THREE.Vector3 {
  const azimuth = THREE.MathUtils.degToRad(azimuthDeg);
  const elevation = THREE.MathUtils.degToRad(elevationDeg);
  const horizontal = Math.cos(elevation);
  return new THREE.Vector3(
    Math.sin(azimuth) * horizontal,
    Math.sin(elevation),
    Math.cos(azimuth) * horizontal
  ).normalize();
}

export function quantizeShadowHalfExtent(camDist: number): number {
  const target = Math.max(0, camDist) * 0.75;
  const stepped = Math.ceil(target / 16) * 16;
  return Math.min(MAX_SHADOW_HALF_EXTENT, Math.max(MIN_SHADOW_HALF_EXTENT, stepped));
}

const _focus = new THREE.Vector3();
const _lightDir = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _snapped = new THREE.Vector3();

export function updateSunShadowFrustum(
  sun: THREE.DirectionalLight,
  lightDir: THREE.Vector3,
  cameraPos: { x: number; y: number; z: number },
  focusPos: { x: number; y: number; z: number } | undefined,
  prevHalfExtent: number
): number {
  if (focusPos) {
    _focus.set(focusPos.x, focusPos.y, focusPos.z);
  } else {
    _focus.set(cameraPos.x, 0, cameraPos.z);
  }

  const dx = cameraPos.x - _focus.x;
  const dy = cameraPos.y - _focus.y;
  const dz = cameraPos.z - _focus.z;
  const camDist = Math.hypot(dx, dy, dz);
  const halfExtent = quantizeShadowHalfExtent(camDist);

  _lightDir.copy(lightDir).normalize();
  _up.set(0, 1, 0);
  if (Math.abs(_lightDir.y) > 0.99) _up.set(0, 0, 1);
  _right.crossVectors(_up, _lightDir).normalize();
  _camUp.crossVectors(_lightDir, _right).normalize();

  const mapSize = sun.shadow.mapSize.width || 2048;
  const texelSize = (halfExtent * 2) / mapSize;
  const u = Math.round(_focus.dot(_right) / texelSize) * texelSize;
  const v = Math.round(_focus.dot(_camUp) / texelSize) * texelSize;
  const w = _focus.dot(_lightDir);

  _snapped
    .set(0, 0, 0)
    .addScaledVector(_right, u)
    .addScaledVector(_camUp, v)
    .addScaledVector(_lightDir, w);

  sun.target.position.copy(_snapped);
  sun.target.updateMatrixWorld();
  sun.position.copy(_snapped).addScaledVector(_lightDir, SUN_LIGHT_DISTANCE);

  if (halfExtent !== prevHalfExtent) {
    const cam = sun.shadow.camera;
    cam.left = -halfExtent;
    cam.right = halfExtent;
    cam.top = halfExtent;
    cam.bottom = -halfExtent;
    cam.far = 280;
    cam.updateProjectionMatrix();
  }
  return halfExtent;
}
