// Dynamic Rayleigh/Mie Atmospheric Sky Dome, Twinkling Night Starfield,
// and continuous 24-hour Day/Sunset/Night lighting color curve.

import * as THREE from 'three';
import type { EnvironmentState } from './environmentTypes';
import { getSkyboxPreset } from './skyboxPresets';
import {
  ATMO_FRAGMENT_SHADER,
  ATMO_VERTEX_SHADER,
  STAR_FRAGMENT_SHADER,
  STAR_VERTEX_SHADER,
  buildStarfieldGeometry
} from './atmosphereShaders';

export interface DayNightLightProfile {
  dayFactor: number;
  sunsetFactor: number;
  nightFactor: number;
  isNight: boolean;
  sunColor: THREE.Color;
  sunIntensityScale: number;
  iblIntensityScale: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  groundColor: THREE.Color;
  mieColor: THREE.Color;
  mieStrength: number;
  starVisibility: number;
  /** How strongly the procedural atmosphere blends over a loaded HDR EXR skybox. */
  atmoOverlayOpacity: number;
}

const C_DAY_ZENITH = new THREE.Color('#2b6fd4');
const C_DAY_HORIZON = new THREE.Color('#b9dcff');
const C_DAY_GROUND = new THREE.Color('#64768c');
const C_SUNSET_ZENITH = new THREE.Color('#283668');
const C_SUNSET_HORIZON = new THREE.Color('#ff965a');
const C_SUNSET_GROUND = new THREE.Color('#3b2c3a');
const C_NIGHT_ZENITH = new THREE.Color('#050918');
const C_NIGHT_HORIZON = new THREE.Color('#13203d');
const C_NIGHT_GROUND = new THREE.Color('#070b14');

const C_SUN_NOON = new THREE.Color('#fff8eb');
const C_SUN_GOLDEN = new THREE.Color('#ff9e59');
const C_MOON_LIGHT = new THREE.Color('#9cb9ee');

/** Computes physically coherent sun/moon light, IBL dimming, sky colors, and stars from ClockTime / elevation. */
export function computeDayNightLightProfile(state: EnvironmentState): DayNightLightProfile {
  const preset = getSkyboxPreset(state.skyboxId);
  const skyLower = state.skyboxId.toLowerCase();
  const isNightSkybox = skyLower === 'night_moon' || skyLower === 'night_stars' || skyLower.includes('night') || skyLower.includes('moonrise');
  const isSunsetSkybox = skyLower === 'sunset' || skyLower.includes('sunset') || skyLower.includes('dusk') || skyLower.includes('twilight');

  const rawDay = THREE.MathUtils.smoothstep(state.sunElevation, -6, 18);
  const dayFactor = isNightSkybox ? 0 : rawDay;
  const nightFactor = 1 - dayFactor;

  const elevSunset = Math.exp(-Math.pow((state.sunElevation - 5) / 13, 2));
  const sunsetFactor = isNightSkybox ? 0 : Math.max(elevSunset, isSunsetSkybox ? 0.8 : 0);
  const isNight = isNightSkybox || state.sunElevation < -2;

  const zenithColor = C_NIGHT_ZENITH.clone().lerp(C_DAY_ZENITH, dayFactor).lerp(C_SUNSET_ZENITH, sunsetFactor * 0.85);
  const horizonColor = C_NIGHT_HORIZON.clone().lerp(C_DAY_HORIZON, dayFactor).lerp(C_SUNSET_HORIZON, sunsetFactor * 0.92);
  const groundColor = C_NIGHT_GROUND.clone().lerp(C_DAY_GROUND, dayFactor).lerp(C_SUNSET_GROUND, sunsetFactor * 0.75);
  const hasCustomSky = Boolean(state.skyZenithColor || state.skyHorizonColor);
  if (state.skyZenithColor) zenithColor.set(state.skyZenithColor);
  if (state.skyHorizonColor) {
    horizonColor.set(state.skyHorizonColor);
    groundColor.set(state.skyHorizonColor).multiplyScalar(0.38);
  }

  const baseSun = new THREE.Color(preset.sunColor).lerp(C_SUN_NOON, 0.25);
  const sunColor = isNight ? C_MOON_LIGHT.clone() : baseSun.lerp(C_SUN_GOLDEN, sunsetFactor * 0.78);
  const sunIntensityScale = isNight ? 0.34 : THREE.MathUtils.lerp(0.62, 1.0, THREE.MathUtils.smoothstep(state.sunElevation, 0, 28));
  const iblIntensityScale = isNight ? (isNightSkybox ? 1.0 : 0.28) : THREE.MathUtils.lerp(0.65, 1.0, dayFactor);
  const mieColor = isNight ? new THREE.Color('#7ca3e6') : new THREE.Color('#ffbe7a').lerp(new THREE.Color('#ff8442'), sunsetFactor);
  const mieStrength = isNight ? 0.35 : 0.45 + sunsetFactor * 0.85;
  const baseStars = isNightSkybox ? 0.95 : THREE.MathUtils.smoothstep(-state.sunElevation, -2, 8);
  const starBoost = state.starIntensity ?? 1;
  const customSpaceStars = hasCustomSky && starBoost > 1 ? (starBoost - 1) * 0.9 : 0;
  const starVisibility = THREE.MathUtils.clamp(Math.max(baseStars * starBoost, customSpaceStars), 0, 1);

  const hasCustomTexture = Boolean(state.customSkyboxUrl);
  // Keep procedural atmosphere 100% opaque over bundled/CDN EXRs (preventing baked sun/moon bleed-through),
  // while leaving creator custom 360 skyboxes visible when no custom sky gradient overrides them.
  const atmoOverlayOpacity = hasCustomTexture && !hasCustomSky ? 0 : 1.0;

  return {
    dayFactor,
    sunsetFactor,
    nightFactor,
    isNight,
    sunColor,
    sunIntensityScale,
    iblIntensityScale,
    zenithColor,
    horizonColor,
    groundColor,
    mieColor,
    mieStrength,
    starVisibility,
    atmoOverlayOpacity
  };
}

const noopRaycast = () => undefined;

export class AtmosphereSkyLayer {
  public readonly dome: THREE.Mesh;
  public readonly stars: THREE.Points;
  private readonly domeMat: THREE.ShaderMaterial;
  private readonly starMat: THREE.ShaderMaterial;

  constructor(radius = 350, starCount = 900) {
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      uniforms: {
        uZenithColor: { value: C_DAY_ZENITH.clone() },
        uHorizonColor: { value: C_DAY_HORIZON.clone() },
        uGroundColor: { value: C_DAY_GROUND.clone() },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.4) },
        uMieColor: { value: new THREE.Color('#ffbe7a') },
        uMieStrength: { value: 0.5 },
        uOpacity: { value: 1.0 },
        uFogColor: { value: new THREE.Color('#a8c0d8') },
        uFogMix: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      side: THREE.BackSide,
      fog: false
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), this.domeMat);
    this.dome.name = 'AtmosphereSkyDome';
    this.dome.renderOrder = -12;
    this.dome.frustumCulled = false;
    this.dome.raycast = noopRaycast;

    this.starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      fog: false
    });
    this.stars = new THREE.Points(buildStarfieldGeometry(starCount, radius - 5), this.starMat);
    this.stars.name = 'AtmosphereStarfield';
    this.stars.renderOrder = -11;
    this.stars.frustumCulled = false;
    this.stars.raycast = noopRaycast;
    this.stars.visible = false;
  }

  public apply(
    profile: DayNightLightProfile,
    sunDir: THREE.Vector3,
    hasHdriBackground: boolean,
    fogColor?: string,
    fogEnabled?: boolean
  ): void {
    this.domeMat.uniforms.uZenithColor.value.copy(profile.zenithColor);
    this.domeMat.uniforms.uHorizonColor.value.copy(profile.horizonColor);
    this.domeMat.uniforms.uGroundColor.value.copy(profile.groundColor);
    this.domeMat.uniforms.uSunDir.value.copy(sunDir);
    this.domeMat.uniforms.uMieColor.value.copy(profile.mieColor);
    this.domeMat.uniforms.uMieStrength.value = profile.mieStrength;
    this.domeMat.uniforms.uOpacity.value = hasHdriBackground ? profile.atmoOverlayOpacity : 1.0;
    if (fogColor) this.domeMat.uniforms.uFogColor.value.set(fogColor);
    this.domeMat.uniforms.uFogMix.value = fogEnabled ? 1.0 : 0.0;

    this.starMat.uniforms.uOpacity.value = profile.starVisibility;
    this.stars.visible = profile.starVisibility > 0.01;
  }

  public setTime(timeSec: number): void {
    this.starMat.uniforms.uTime.value = timeSec;
  }

  public dispose(): void {
    this.dome.geometry.dispose();
    this.domeMat.dispose();
    this.stars.geometry.dispose();
    this.starMat.dispose();
  }
}
