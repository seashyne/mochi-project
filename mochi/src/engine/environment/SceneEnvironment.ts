// Applies an EnvironmentState to a THREE.Scene: HDR skybox lighting, sun,
// ambient fill, and fog. Decoded HDR textures are cached per preset id so
// switching skyboxes in the Studio does not re-download or re-decode.

import * as THREE from 'three';
import type { EnvironmentState } from './environmentTypes';
import { getSkyboxPreset, resolveSkyboxUrl } from './skyboxPresets';
import { CelestialSky, computeMoonVector } from './celestialSky';
import { computeDayNightLightProfile } from './atmosphereSky';
import { clearSkyboxTextureCache, detectSkyboxFormat, loadSkyboxTexture } from './skyboxTextureLoader';
import { createAmbientIblTexture, createSoftBackgroundTexture } from './skyboxBackgroundClamp';
import {
  computeHdrIblScale,
  DEFAULT_SHADOW_HALF_EXTENT,
  SUN_LIGHT_DISTANCE,
  sunDirection,
  updateSunShadowFrustum
} from './sceneEnvironmentHelpers';

export { clearSkyboxTextureCache, computeHdrIblScale };

export interface ApplyEnvironmentOptions {
  assetBase?: string;
  onError?: (error: Error) => void;
}

const sceneEnvRegistry = new WeakMap<THREE.Scene, SceneEnvironment>();
const _camForward = new THREE.Vector3();
const _autoFocus = new THREE.Vector3();

export function updateSceneEnvironment(
  scene: THREE.Scene | null | undefined,
  dt: number,
  cameraPos?: { x: number; y: number; z: number },
  focusPos?: { x: number; y: number; z: number }
): void {
  if (scene) sceneEnvRegistry.get(scene)?.update(dt, cameraPos, focusPos);
}

export class SceneEnvironment {
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private skyFill: THREE.DirectionalLight;
  private ambient: THREE.HemisphereLight;
  private celestial: CelestialSky;
  private environmentTexture: THREE.Texture | null = null;
  private loadedUrl: string | null = null;
  private loadedRenderer: THREE.WebGLRenderer | null = null;
  private requestId = 0;
  private disposed = false;
  private state: EnvironmentState;
  private assetBase = '';
  private skyboxIblScale = 1;
  private currentLightDir = new THREE.Vector3(0.4, 0.8, -0.4).normalize();
  private shadowHalfExtent = DEFAULT_SHADOW_HALF_EXTENT;
  private hasExternalFocus = false;

  constructor(scene: THREE.Scene, state: EnvironmentState) {
    this.scene = scene;
    this.state = state;
    sceneEnvRegistry.set(this.scene, this);
    // Mute standalone Studio fallback lights so SceneEnvironment is the sole authoritative rig.
    for (const fallbackName of ['StudioFallbackAmbient', 'StudioFallbackSun']) {
      const legacy = this.scene.getObjectByName(fallbackName);
      if (legacy) legacy.visible = false;
    }
    this.sun = new THREE.DirectionalLight('#ffffff', 2);
    this.sun.name = 'EnvironmentSun';
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 280;
    this.sun.shadow.camera.left = -DEFAULT_SHADOW_HALF_EXTENT;
    this.sun.shadow.camera.right = DEFAULT_SHADOW_HALF_EXTENT;
    this.sun.shadow.camera.top = DEFAULT_SHADOW_HALF_EXTENT;
    this.sun.shadow.camera.bottom = -DEFAULT_SHADOW_HALF_EXTENT;
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.022;
    this.sun.shadow.radius = 1.4;
    this.skyFill = new THREE.DirectionalLight('#b8d4ff', 0.34);
    this.skyFill.name = 'EnvironmentSkyFill';
    this.skyFill.castShadow = false;
    this.ambient = new THREE.HemisphereLight('#ffffff', '#4a5568', 0.72);
    this.ambient.name = 'EnvironmentAmbient';
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.scene.add(this.skyFill);
    this.scene.add(this.ambient);
    this.celestial = new CelestialSky(this.scene);
    this.celestial.onBeforeCameraRender = (cam) => this.syncShadowFromCamera(cam);
    this.applyLighting(state);
  }

  private syncShadowFromCamera(camera: THREE.Camera): void {
    if (this.hasExternalFocus) return;
    camera.getWorldDirection(_camForward);
    const lookAhead = Math.min(12, Math.max(4, Math.max(0, camera.position.y) * 0.6));
    _autoFocus.copy(camera.position).addScaledVector(_camForward, lookAhead);
    _autoFocus.y = Math.max(-10, Math.min(20, _autoFocus.y * 0.25));
    this.shadowHalfExtent = updateSunShadowFrustum(
      this.sun,
      this.currentLightDir,
      camera.position,
      _autoFocus,
      this.shadowHalfExtent
    );
  }

  getState(): EnvironmentState {
    return this.state;
  }

  getSun(): THREE.DirectionalLight {
    return this.sun;
  }

  getAmbient(): THREE.HemisphereLight {
    return this.ambient;
  }

  getCelestial(): CelestialSky {
    return this.celestial;
  }

  update(
    dt: number,
    cameraPos?: { x: number; y: number; z: number },
    focusPos?: { x: number; y: number; z: number }
  ): void {
    this.celestial.update(dt, cameraPos);
    if (cameraPos) {
      if (focusPos) this.hasExternalFocus = true;
      this.shadowHalfExtent = updateSunShadowFrustum(
        this.sun,
        this.currentLightDir,
        cameraPos,
        focusPos,
        this.shadowHalfExtent
      );
    }
  }

  // Lighting-only update: cheap enough to call on every inspector slider move.
  applyLighting(state: EnvironmentState): void {
    this.state = state;
    const preset = getSkyboxPreset(state.skyboxId);
    const profile = computeDayNightLightProfile(state);
    this.sun.color.copy(profile.sunColor);
    this.sun.intensity = preset.sunIntensity * state.brightness * profile.sunIntensityScale * 1.12;
    const lightDir = profile.isNight
      ? computeMoonVector(state)
      : sunDirection(state.sunAzimuth, state.sunElevation);
    this.currentLightDir.copy(lightDir).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.currentLightDir, SUN_LIGHT_DISTANCE);
    this.skyFill.position.set(
      this.sun.target.position.x - this.currentLightDir.x * 60,
      this.sun.target.position.y + 42,
      this.sun.target.position.z - this.currentLightDir.z * 60
    );
    const isSunset = profile.sunsetFactor > 0.35;
    this.skyFill.color.set(profile.isNight ? '#445882' : isSunset ? '#c6a4cc' : '#b8d4ff');
    this.skyFill.intensity = (profile.isNight ? 0.16 : isSunset ? 0.3 : 0.42) * state.brightness;
    this.ambient.color.set(state.ambientColor);
    this.ambient.groundColor.set(state.outdoorAmbientColor);
    this.ambient.intensity = state.ambientIntensity * state.brightness;

    if (this.environmentTexture) {
      this.scene.backgroundIntensity = state.exposure * state.diffuseScale * profile.iblIntensityScale * this.skyboxIblScale;
      this.scene.environmentIntensity = state.exposure * state.specularScale * profile.iblIntensityScale * this.skyboxIblScale;
    }

    if (state.fogEnabled) {
      this.scene.fog = new THREE.FogExp2(state.fogColor, state.fogDensity);
    } else {
      this.scene.fog = null;
    }
    this.celestial.apply(state, this.assetBase, this.environmentTexture !== null, profile);
  }

  async apply(
    state: EnvironmentState,
    renderer: THREE.WebGLRenderer,
    options: ApplyEnvironmentOptions = {}
  ): Promise<void> {
    if (options.assetBase !== undefined) this.assetBase = options.assetBase;
    this.applyLighting(state);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = state.exposure * 1.08;
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const preset = getSkyboxPreset(state.skyboxId);
    const url = state.customSkyboxUrl
      ? resolveSkyboxUrl(state.customSkyboxUrl, options.assetBase)
      : resolveSkyboxUrl(preset.environment, options.assetBase);
    const format = state.customSkyboxUrl ? state.customSkyboxFormat : undefined;
    const cacheId = `${format ?? 'auto'}::${url}`;
    if (this.loadedUrl === cacheId && this.loadedRenderer === renderer && this.environmentTexture) {
      return;
    }
    const requestId = ++this.requestId;

    try {
      const texture = await loadSkyboxTexture(url, format);
      if (this.disposed || requestId !== this.requestId) return;

      const softSource = this.state.customSkyboxUrl
        ? texture
        : createSoftBackgroundTexture(texture);
      const iblSource = createAmbientIblTexture(texture);
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const target = pmrem.fromEquirectangular(iblSource);
      pmrem.dispose();

      this.disposeEnvironmentTexture();
      this.environmentTexture = target.texture;
      this.loadedUrl = cacheId;
      this.loadedRenderer = renderer;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      this.skyboxIblScale = computeHdrIblScale(texture, detectSkyboxFormat(url, format));

      const profile = computeDayNightLightProfile(this.state);
      this.scene.background = softSource;
      this.scene.environment = target.texture;
      this.scene.backgroundIntensity = this.state.exposure * this.state.diffuseScale * profile.iblIntensityScale * this.skyboxIblScale;
      this.scene.environmentIntensity = this.state.exposure * this.state.specularScale * profile.iblIntensityScale * this.skyboxIblScale;
      this.celestial.apply(this.state, this.assetBase, true, profile);
    } catch (error) {
      options.onError?.(error as Error);
    }
  }

  private disposeEnvironmentTexture(): void {
    if (this.environmentTexture) {
      this.environmentTexture.dispose();
      this.environmentTexture = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.requestId++;
    this.loadedUrl = null;
    this.loadedRenderer = null;
    sceneEnvRegistry.delete(this.scene);
    this.disposeEnvironmentTexture();
    this.celestial.dispose();
    this.scene.remove(this.sun);
    this.scene.remove(this.sun.target);
    this.scene.remove(this.skyFill);
    this.scene.remove(this.ambient);
    this.sun.dispose();
    this.skyFill.dispose();
    this.ambient.dispose();
    this.scene.fog = null;
    this.scene.environment = null;
    this.scene.background = null;
  }
}
