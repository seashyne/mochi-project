// Milestone M1 dedicated tests for Feature #3 (single-sun lighting, atmoOverlayOpacity,
// createAmbientIblTexture, CelestialSky.onBeforeCameraRender) and Feature #4 (procedural
// sRGB/bump textures, runtimeMaterial parity, dynamic shadow frustum, StudioScene post-fx).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    info = { render: { calls: 10, triangles: 500, lines: 0, points: 0 }, memory: { textures: 1, geometries: 1 } };
    shadowMap = { enabled: true, type: actual.PCFSoftShadowMap };
    toneMapping = actual.NoToneMapping;
    toneMappingExposure = 1;
    constructor({ canvas }: { canvas?: HTMLCanvasElement } = {}) {
      this.domElement = canvas || ({ width: 800, height: 600, clientWidth: 800, clientHeight: 600 } as HTMLCanvasElement);
    }
    setSize = vi.fn();
    setPixelRatio = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...actual, WebGLRenderer: MockWebGLRenderer };
});

import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { ATMO_FRAGMENT_SHADER, ATMO_VERTEX_SHADER, STAR_VERTEX_SHADER } from '../src/engine/environment/atmosphereShaders';
import { CLOUD_VERTEX_SHADER } from '../src/engine/environment/cloudShaders';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { createAmbientIblTexture, createSoftBackgroundTexture } from '../src/engine/environment/skyboxBackgroundClamp';
import { computeHdrIblScale, updateSunShadowFrustum } from '../src/engine/environment/sceneEnvironmentHelpers';
import { CelestialSky } from '../src/engine/environment/celestialSky';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import {
  buildProceduralStudioMaterial,
  getProceduralBumpTexture,
  getProceduralTexture
} from '../src/engine/studio/proceduralMaterials';
import { createRuntimeMaterial } from '../src/engine/scene/runtimeMaterial';
import { createStudioViewportCore } from '../src/engine/studio/studioSceneBootstrap';
import { StudioScene } from '../src/engine/studio/studioScene';
import { createFakeEventTarget, createMockCanvas, withMockGlobals } from './e2e_r1_r4_helpers';

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

function measureMaxLuminance(texture: THREE.Texture): number {
  const img = texture.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const data = img.data;
  const isHalf = data instanceof Uint16Array;
  const stride = Math.round(data.length / (img.width * img.height));
  let maxLum = 0;
  for (let i = 0; i + 2 < data.length; i += stride) {
    const r = isHalf ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i];
    const g = isHalf ? THREE.DataUtils.fromHalfFloat(data[i + 1]) : data[i + 1];
    const b = isHalf ? THREE.DataUtils.fromHalfFloat(data[i + 2]) : data[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum > maxLum) maxLum = lum;
  }
  return maxLum;
}

function createFake2dCtx(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    fillStyle: '#fff',
    strokeStyle: '#000',
    lineWidth: 1,
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad)
  } as unknown as CanvasRenderingContext2D;
}

describe('M1 Feature #3 & #4: Lighting, IBL, Materials & Shadow Parity', () => {
  it('sets atmoOverlayOpacity to 1.0 across presets and 0 only for custom skyboxes without custom gradients', () => {
    for (const skyboxId of ['day_clear', 'sunset', 'night_moon', 'night_stars'] as const) {
      const profile = computeDayNightLightProfile({ ...STARTER_ENVIRONMENT, skyboxId });
      expect(profile.atmoOverlayOpacity).toBe(1.0);
    }

    const customOnly = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      customSkyboxUrl: 'https://cdn.example.com/custom.exr',
      skyZenithColor: undefined,
      skyHorizonColor: undefined
    });
    expect(customOnly.atmoOverlayOpacity).toBe(0);

    const customWithGradient = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      customSkyboxUrl: 'https://cdn.example.com/custom.exr',
      skyZenithColor: '#1e1045'
    });
    expect(customWithGradient.atmoOverlayOpacity).toBe(1.0);
  });

  it('createAmbientIblTexture suppresses solar spikes in a separate cache without mutating raw EXR or soft background', () => {
    const exrPath = resolve(process.cwd(), 'public/skyboxes/day_clear/env.exr');
    const parsed = new EXRLoader().parse(toArrayBuffer(readFileSync(exrPath)));
    const rawTex = new THREE.DataTexture(parsed.data, parsed.width, parsed.height, parsed.format, parsed.type);
    rawTex.needsUpdate = true;

    const rawMax = measureMaxLuminance(rawTex);
    const rawScale = computeHdrIblScale(rawTex, 'exr');
    const softTex = createSoftBackgroundTexture(rawTex);
    const iblTex = createAmbientIblTexture(rawTex);

    expect(iblTex).not.toBe(rawTex);
    expect(iblTex).not.toBe(softTex);
    expect(createAmbientIblTexture(rawTex)).toBe(iblTex);
    expect(measureMaxLuminance(iblTex)).toBeLessThan(0.85);
    expect(measureMaxLuminance(rawTex)).toBeCloseTo(rawMax, 1);
    expect(computeHdrIblScale(rawTex, 'exr')).toBeCloseTo(rawScale, 6);
  });

  it('generates SRGBColorSpace albedo + NoColorSpace bumpMap and caps dielectric envMapIntensity in proceduralMaterials', () => {
    const fakeDocument = {
      createElement: () => ({ width: 128, height: 128, getContext: () => createFake2dCtx() })
    };
    withMockGlobals({ document: fakeDocument }, () => {
      const albedo = getProceduralTexture('wood');
      const bump = getProceduralBumpTexture('wood');
      expect(albedo).not.toBeNull();
      expect(bump).not.toBeNull();
      expect(albedo).not.toBe(bump);
      expect(albedo!.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(albedo!.anisotropy).toBeGreaterThanOrEqual(4);
      expect(bump!.colorSpace).toBe(THREE.NoColorSpace);

      const woodMat = buildProceduralStudioMaterial(new THREE.Color('#a16207'), 'wood');
      expect(woodMat.map).toBe(albedo);
      expect(woodMat.bumpMap).toBe(bump);
      expect(woodMat.bumpScale).toBe(0.015);
      expect(woodMat.roughness).toBe(0.85);
      expect(woodMat.metalness).toBe(0);
      expect(woodMat.envMapIntensity).toBeLessThanOrEqual(0.22);

      const plasticMat = buildProceduralStudioMaterial(new THREE.Color('#3b82f6'), 'plastic', 0, 0);
      expect(plasticMat.envMapIntensity).toBeLessThanOrEqual(0.25);
    });
  });

  it('matches glass, neon, and wood material parity in runtimeMaterial', () => {
    const glassMat = createRuntimeMaterial(
      { material: 'glass', transparency: 0.2, reflectance: 0.4 },
      { color: 0xffffff },
      false
    ) as THREE.MeshStandardMaterial;
    expect(glassMat.transparent).toBe(true);
    expect(glassMat.opacity).toBeCloseTo(0.4, 5);
    expect(glassMat.envMapIntensity).toBeCloseTo(0.22 + 0.4 * 0.75, 5);

    const glassDefault = createRuntimeMaterial(
      { material: 'glass', transparency: 0 },
      { color: 0xffffff },
      false
    ) as THREE.MeshStandardMaterial;
    expect(glassDefault.opacity).toBeCloseTo(0.5, 5);
    expect(glassDefault.envMapIntensity).toBeCloseTo(0.22, 5);

    const neonInstanced = createRuntimeMaterial(
      { material: 'neon' },
      { color: 0xffffff },
      true,
      new THREE.Color('#ff0000')
    ) as THREE.MeshStandardMaterial;
    expect(neonInstanced.color.r).toBeCloseTo(0.25, 4);
    expect(neonInstanced.color.g).toBeCloseTo(0.25, 4);
    expect(neonInstanced.color.b).toBeCloseTo(0.25, 4);
    expect(neonInstanced.envMapIntensity).toBe(0.25);
    expect(neonInstanced.emissive.r).toBeCloseTo(1, 4);

    const woodRuntime = createRuntimeMaterial(
      { material: 'wood' },
      { color: 0x8b5a2b },
      false
    ) as THREE.MeshStandardMaterial;
    expect(woodRuntime.roughness).toBeCloseTo(0.85, 5);
    expect(woodRuntime.metalness).toBe(0);
  });

  it('tracks texel-snapped sun shadow frustum, fires CelestialSky.onBeforeCameraRender, and configures StudioScene ACESFilmic + post-processing', () => {
    const sun = new THREE.DirectionalLight('#ffffff', 2);
    sun.shadow.mapSize.set(2048, 2048);
    const lightDir = new THREE.Vector3(0.4, 0.8, -0.4).normalize();

    const nextHalf = updateSunShadowFrustum(
      sun,
      lightDir,
      { x: 150, y: 80, z: 150 },
      { x: 0, y: 0, z: 0 },
      85
    );
    expect(nextHalf).toBeGreaterThan(85);
    expect(sun.shadow.camera.right - sun.shadow.camera.left).toBeGreaterThan(170);
    expect(sun.shadow.camera.far).toBe(280);

    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.25, 1000);
    cam.position.set(120, 40, -60);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);

    const onBeforeSpy = vi.fn(env.getCelestial().onBeforeCameraRender!);
    env.getCelestial().onBeforeCameraRender = onBeforeSpy;
    env.getCelestial().atmosphere.dome.onBeforeRender(
      {} as THREE.WebGLRenderer,
      scene,
      cam,
      env.getCelestial().atmosphere.dome.geometry,
      env.getCelestial().atmosphere.dome.material as THREE.Material,
      null
    );
    expect(onBeforeSpy).toHaveBeenCalledWith(cam);
    expect(env.getSun().target.position.length()).toBeGreaterThan(10);
    env.dispose();

    const canvas = createMockCanvas(800, 600);
    const fakeWindow = createFakeEventTarget();
    withMockGlobals({ window: fakeWindow, document: { activeElement: null } }, () => {
      const core = createStudioViewportCore(canvas as unknown as HTMLCanvasElement);
      expect(core.renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
      core.pipeline.dispose();
      core.renderer.dispose();

      const studio = new StudioScene();
      studio.init(canvas as unknown as HTMLCanvasElement);
      expect(() =>
        studio.setPostProcessingConfig({
          bloomEnabled: true,
          bloomIntensity: 0.6,
          bloomThreshold: 0.75,
          contrast: 1.1,
          saturation: 1.15,
          tintColor: '#fff1e0'
        })
      ).not.toThrow();
      studio.destroy();
    });
  });

  it('pins sky dome/clouds/stars to far plane (xyww), scales with camera.far, and blends horizon with active fog', () => {
    expect(ATMO_VERTEX_SHADER).toContain('gl_Position = clipPos.xyww;');
    expect(CLOUD_VERTEX_SHADER).toContain('gl_Position = clipPos.xyww;');
    expect(STAR_VERTEX_SHADER).toContain('gl_Position = clipPos.xyww;');
    expect(ATMO_FRAGMENT_SHADER).toContain('uFogColor');

    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, {
      ...STARTER_ENVIRONMENT,
      fogEnabled: true,
      fogColor: '#e09a6c'
    });
    const celestial = env.getCelestial();
    const domeMat = celestial.atmosphere.dome.material as THREE.ShaderMaterial;
    const cloudMat = celestial.cloudDome.material as THREE.ShaderMaterial;
    expect(domeMat.depthFunc).toBe(THREE.LessEqualDepth);
    expect(domeMat.depthWrite).toBe(false);
    expect(cloudMat.depthFunc).toBe(THREE.LessEqualDepth);
    expect(domeMat.uniforms.uFogMix.value).toBe(1);
    expect((domeMat.uniforms.uFogColor.value as THREE.Color).getHexString()).toBe('e09a6c');

    const farCam = new THREE.PerspectiveCamera(50, 1, 0.25, 4000);
    farCam.position.set(0, 600, 800);
    celestial.atmosphere.dome.onBeforeRender(
      {} as THREE.WebGLRenderer,
      scene,
      farCam,
      celestial.atmosphere.dome.geometry,
      domeMat,
      null
    );
    expect(celestial.root.scale.x).toBeGreaterThan(5);
    env.dispose();
  });
});
