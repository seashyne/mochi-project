// Celestial math, sprite texture loading, and cloud tint uniform helpers.

import * as THREE from 'three';
import type { EnvironmentState } from './environmentTypes';
import type { DayNightLightProfile } from './atmosphereSky';

export const CELESTIAL_SUN_URL = '/skyboxes/celestial/sun.png';
export const CELESTIAL_MOON_PHASES_URL = '/skyboxes/celestial/moon_phases.png';
export const MOON_PHASE_FRAMES = 8;
export const SKY_RADIUS = 340;

const PHASE_LABELS = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent'
] as const;

const sharedTextureCache = new Map<string, THREE.Texture>();
let cachedSunCoronaTexture: THREE.Texture | null = null;

/**
 * Generates a smooth exponential radial atmospheric glow texture for the solar halo.
 * Unlike the crisp sun disc PNG, its alpha decays smoothly to 0 well before the quad edge
 * so the sun never exhibits a hard second ring or bullseye outline.
 */
export function createSunCoronaTexture(): THREE.Texture {
  if (cachedSunCoronaTexture) return cachedSunCoronaTexture;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      // Smooth Rayleigh/Mie double-exponential corona fading cleanly to 0 before quad edge.
      const edgeFade = Math.max(0, 1 - r) * Math.max(0, 1 - r);
      const glow = (0.58 * Math.exp(-r * r * 24) + 0.42 * Math.exp(-r * 4.4)) * edgeFade;
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = Math.round(252 - r * 42);
      data[idx + 2] = Math.round(238 - r * 98);
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(glow * 245)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedSunCoronaTexture = tex;
  return tex;
}

export function loadSpriteTexture(url: string): THREE.Texture | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const cached = sharedTextureCache.get(url);
  if (cached) return cached;
  try {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    sharedTextureCache.set(url, tex);
    return tex;
  } catch {
    return null;
  }
}

export function moonPhaseIndex(phase: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(phase) ? phase : 0.5));
  return Math.round(clamped * (MOON_PHASE_FRAMES - 1));
}

export function moonPhaseLabel(phase: number): string {
  return PHASE_LABELS[moonPhaseIndex(phase)];
}

export function computeSunVector(azimuthDeg: number, elevationDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const h = Math.cos(el);
  return new THREE.Vector3(Math.sin(az) * h, Math.sin(el), Math.cos(az) * h).normalize();
}

export function computeMoonVector(state: Pick<EnvironmentState, 'skyboxId' | 'sunAzimuth' | 'sunElevation'>): THREE.Vector3 {
  const hours = (((state.sunAzimuth % 360) + 360) % 360) / 360 * 24;
  const moonAzimuth = (state.sunAzimuth + 180) % 360;
  let moonElev = Math.sin(((hours + 6) / 12) * Math.PI) * 68;
  const skyLower = state.skyboxId.toLowerCase();
  const isNightSkybox = skyLower === 'night_moon' || skyLower === 'night_stars' || skyLower.includes('night') || skyLower.includes('moonrise');
  if (isNightSkybox && moonElev < 34) {
    moonElev = 44;
  }
  return computeSunVector(moonAzimuth, moonElev);
}

export function applyCloudTintUniforms(
  uniforms: Record<string, THREE.IUniform>,
  state: EnvironmentState,
  profile: DayNightLightProfile,
  isNight: boolean,
  isSunset: boolean
): void {
  if (state.cloudColor) {
    (uniforms.uCloudColor.value as THREE.Color).set(state.cloudColor);
    (uniforms.uCloudShadow.value as THREE.Color).set(state.cloudColor).multiplyScalar(0.62);
    (uniforms.uSunTint.value as THREE.Color).copy(profile.horizonColor);
  } else if (isNight) {
    (uniforms.uCloudColor.value as THREE.Color).set('#5e749b');
    (uniforms.uCloudShadow.value as THREE.Color).set('#1a243b');
    (uniforms.uSunTint.value as THREE.Color).set('#9eb8e8');
  } else if (isSunset) {
    (uniforms.uCloudColor.value as THREE.Color).set('#ffd0a3');
    (uniforms.uCloudShadow.value as THREE.Color).set('#7a5970');
    (uniforms.uSunTint.value as THREE.Color).set('#ff9952');
  } else {
    (uniforms.uCloudColor.value as THREE.Color).set('#ffffff');
    (uniforms.uCloudShadow.value as THREE.Color).set('#b4cbe0');
    (uniforms.uSunTint.value as THREE.Color).set('#fff3d6');
  }
}
