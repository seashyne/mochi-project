// Celestial Sky Renderer: Sun disc + glow halo, 8-phase Lunar Moon disc,
// and animated perspective-projected 3D volumetric-style Cloud Dome.

import * as THREE from 'three';
import type { EnvironmentState } from './environmentTypes';
import { resolveSkyboxUrl } from './skyboxPresets';
import { CLOUD_FRAGMENT_SHADER, CLOUD_VERTEX_SHADER } from './cloudShaders';
import {
  AtmosphereSkyLayer,
  computeDayNightLightProfile,
  type DayNightLightProfile
} from './atmosphereSky';
import {
  applyCloudTintUniforms,
  CELESTIAL_MOON_PHASES_URL,
  CELESTIAL_SUN_URL,
  computeMoonVector,
  computeSunVector,
  createSunCoronaTexture,
  loadSpriteTexture,
  MOON_PHASE_FRAMES,
  moonPhaseIndex,
  moonPhaseLabel,
  SKY_RADIUS
} from './celestialSkyHelpers';

export {
  CELESTIAL_MOON_PHASES_URL,
  CELESTIAL_SUN_URL,
  computeMoonVector,
  computeSunVector,
  moonPhaseIndex,
  moonPhaseLabel
};

const noopRaycast = () => undefined;

export class CelestialSky {
  public readonly root = new THREE.Group();
  public readonly atmosphere: AtmosphereSkyLayer;
  public readonly sunSprite: THREE.Sprite;
  public readonly sunHalo: THREE.Sprite;
  public readonly moonSprite: THREE.Sprite;
  public readonly cloudDome: THREE.Mesh;
  public onBeforeCameraRender?: (camera: THREE.Camera) => void;

  private readonly sunMat: THREE.SpriteMaterial;
  private readonly haloMat: THREE.SpriteMaterial;
  private readonly moonMat: THREE.SpriteMaterial;
  private moonTexture: THREE.Texture | null = null;
  private readonly cloudMat: THREE.ShaderMaterial;

  private cloudTime = 0;
  private cloudSpeed = 1.0;
  private lastRenderMs = 0;
  private hasExternalTick = false;
  private loadedBase: string | null = null;

  constructor(private readonly scene: THREE.Scene) {
    this.root.name = 'CelestialSkyRoot';
    this.root.frustumCulled = false;

    const additiveOpts = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };
    this.sunMat = new THREE.SpriteMaterial({ color: '#fff7e0', ...additiveOpts });
    this.haloMat = new THREE.SpriteMaterial({ color: '#ffd28a', opacity: 0.35, ...additiveOpts });
    this.moonMat = new THREE.SpriteMaterial({ color: '#e8effc', ...additiveOpts });

    const makeSkySprite = (mat: THREE.SpriteMaterial, name: string, order: number) => {
      const sprite = new THREE.Sprite(mat);
      sprite.name = name;
      sprite.renderOrder = order;
      sprite.frustumCulled = false;
      sprite.raycast = noopRaycast;
      return sprite;
    };
    this.sunSprite = makeSkySprite(this.sunMat, 'CelestialSun', -10);
    this.sunHalo = makeSkySprite(this.haloMat, 'CelestialSunHalo', -11);
    this.moonSprite = makeSkySprite(this.moonMat, 'CelestialMoon', -10);

    const domeGeo = new THREE.SphereGeometry(SKY_RADIUS - 20, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uCloudCover: { value: 0.45 },
        uCloudColor: { value: new THREE.Color('#ffffff') },
        uCloudShadow: { value: new THREE.Color('#b6cce0') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.4) },
        uSunTint: { value: new THREE.Color('#fff2d6') }
      },
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      side: THREE.BackSide,
      fog: false
    });

    this.cloudDome = new THREE.Mesh(domeGeo, this.cloudMat);
    this.cloudDome.name = 'CelestialCloudDome';
    this.cloudDome.renderOrder = -9;
    this.cloudDome.frustumCulled = false;
    this.cloudDome.raycast = noopRaycast;
    this.atmosphere = new AtmosphereSkyLayer(SKY_RADIUS + 10);
    this.atmosphere.dome.onBeforeRender = (_r, _s, camera) => {
      this.syncSkyTransform(camera);
      this.onBeforeCameraRender?.(camera);
      if (this.hasExternalTick) return;
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if (this.lastRenderMs > 0 && now > this.lastRenderMs) {
        const dt = Math.min(0.1, (now - this.lastRenderMs) / 1000);
        this.cloudTime += dt * this.cloudSpeed;
        this.cloudMat.uniforms.uTime.value = this.cloudTime;
        this.atmosphere.setTime(this.cloudTime);
      }
      this.lastRenderMs = now;
    };

    this.root.add(
      this.atmosphere.dome,
      this.atmosphere.stars,
      this.sunHalo,
      this.sunSprite,
      this.moonSprite,
      this.cloudDome
    );
    this.scene.add(this.root);
  }

  private ensureTextures(assetBase: string): void {
    if (this.loadedBase === assetBase) return;
    this.loadedBase = assetBase;
    const sunTex = loadSpriteTexture(resolveSkyboxUrl(CELESTIAL_SUN_URL, assetBase));
    if (sunTex) {
      this.sunMat.map = sunTex;
      this.sunMat.needsUpdate = true;
    }
    const coronaTex = createSunCoronaTexture();
    if (coronaTex) {
      this.haloMat.map = coronaTex;
      this.haloMat.needsUpdate = true;
    }
    const moonBase = loadSpriteTexture(resolveSkyboxUrl(CELESTIAL_MOON_PHASES_URL, assetBase));
    if (moonBase) {
      const cloned = moonBase.clone();
      cloned.needsUpdate = true;
      cloned.repeat.set(1 / MOON_PHASE_FRAMES, 1);
      cloned.offset.set(0.5, 0);
      this.moonTexture = cloned;
      this.moonMat.map = cloned;
      this.moonMat.needsUpdate = true;
    }
  }

  public apply(
    state: EnvironmentState,
    assetBase = '',
    hasHdriBackground = false,
    profile: DayNightLightProfile = computeDayNightLightProfile(state)
  ): void {
    this.ensureTextures(assetBase);
    const enabled = state.celestialEnabled !== false;
    this.root.visible = enabled;
    if (!enabled) return;

    const isNight = profile.isNight;
    const isSunset = profile.sunsetFactor > 0.35;
    const sunDir = computeSunVector(state.sunAzimuth, state.sunElevation);
    const moonDir = computeMoonVector(state);
    this.atmosphere.apply(profile, isNight ? moonDir : sunDir, hasHdriBackground, state.fogColor, state.fogEnabled);

    const hideCustomSun =
      Boolean(state.customSkyboxUrl) && !state.skyZenithColor && !state.skyHorizonColor;
    const sunScale = 22 * (state.sunSize ?? 1.0);
    this.sunSprite.position.copy(sunDir).multiplyScalar(SKY_RADIUS);
    this.sunHalo.position.copy(this.sunSprite.position);
    this.sunSprite.scale.set(sunScale, sunScale, 1);
    this.sunHalo.scale.set(sunScale * 5.2, sunScale * 5.2, 1);

    const sunVis =
      isNight || hideCustomSun ? 0 : THREE.MathUtils.smoothstep(state.sunElevation, -4, 6);
    this.sunSprite.visible = sunVis > 0.01;
    this.sunHalo.visible = sunVis > 0.01;
    this.sunMat.opacity = sunVis;
    this.haloMat.opacity = sunVis * 0.55;
    this.sunMat.color.set(isSunset ? '#ffdfa8' : '#fffaf0');
    this.haloMat.color.set(isSunset ? '#ff9d52' : '#ffe3a8');

    const moonScale = 28 * (state.moonSize ?? 1.0);
    this.moonSprite.position.copy(moonDir).multiplyScalar(SKY_RADIUS);
    this.moonSprite.scale.set(moonScale, moonScale, 1);
    const moonElevDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(moonDir.y, -1, 1)));
    const moonVis = THREE.MathUtils.smoothstep(moonElevDeg, -3, 8) * (isNight || state.sunElevation < 4 ? 1.0 : 0.45);
    this.moonSprite.visible = moonVis > 0.01;
    this.moonMat.opacity = moonVis;

    const phaseIdx = moonPhaseIndex(state.moonPhase ?? 0.5);
    if (this.moonTexture) this.moonTexture.offset.x = phaseIdx / MOON_PHASE_FRAMES;

    const cover = state.cloudCover ?? 0.45;
    this.cloudSpeed = state.cloudSpeed ?? 1.0;
    this.cloudDome.visible = cover > 0.01;
    this.cloudMat.uniforms.uCloudCover.value = cover;
    this.cloudMat.uniforms.uSunDir.value.copy(isNight ? moonDir : sunDir);
    applyCloudTintUniforms(this.cloudMat.uniforms, state, profile, isNight, isSunset);
  }

  private syncSkyTransform(camera: THREE.Camera): void {
    this.root.position.copy(camera.position);
    const far = (camera as THREE.PerspectiveCamera).far || 1000;
    const fit = Math.max(0.25, (far * 0.88) / (SKY_RADIUS + 15));
    this.root.scale.setScalar(fit);
    this.root.updateMatrixWorld(true);
  }

  public update(dt: number, cameraPos?: { x: number; y: number; z: number }): void {
    this.hasExternalTick = true;
    if (cameraPos) this.root.position.set(cameraPos.x, cameraPos.y, cameraPos.z);
    this.root.updateMatrixWorld(true);
    if (dt > 0) {
      this.cloudTime += dt * this.cloudSpeed;
      this.cloudMat.uniforms.uTime.value = this.cloudTime;
      this.atmosphere.setTime(this.cloudTime);
    }
  }

  public getCloudTime(): number {
    return this.cloudTime;
  }

  public dispose(): void {
    this.scene.remove(this.root);
    this.atmosphere.dispose();
    this.cloudDome.geometry.dispose();
    this.cloudMat.dispose();
    this.sunMat.dispose();
    this.haloMat.dispose();
    this.moonMat.dispose();
    this.moonTexture?.dispose();
  }
}
