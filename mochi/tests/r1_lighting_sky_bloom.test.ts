// R1 regression tests: HDR EXR IBL scaling, custom skybox non-occlusion,
// shader HDR clamping, CelestialSky matrixWorld sync, non-clobbering bloom
// settings bridges, and neon/plastic material balance.

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { describe, expect, it, vi } from 'vitest';
import {
  computeHdrIblScale,
  SceneEnvironment,
  updateSceneEnvironment
} from '../src/engine/environment/SceneEnvironment';
import * as skyboxLoader from '../src/engine/environment/skyboxTextureLoader';
import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { CLOUD_FRAGMENT_SHADER } from '../src/engine/environment/cloudShaders';
import {
  normalizeEnvironmentState,
  STARTER_ENVIRONMENT
} from '../src/engine/environment/environmentTypes';
import { getSkyboxPreset, isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import {
  COLOR_GRADING_SHADER,
  DEFAULT_POST_PROCESSING_CONFIG,
  normalizePostProcessingConfig,
  PostProcessingPipeline
} from '../src/engine/rendering/PostProcessingPipeline';
import { applySettingsToEngine } from '../src/engine/runtime/applyEngineSettings';
import { applyGameSettingsToSession } from '../src/components/player/applyGameSettings';
import { DEFAULT_GAME_SETTINGS } from '../src/store/useGameSettingsStore';
import { buildProceduralStudioMaterial } from '../src/engine/studio/proceduralMaterials';
import { createRuntimeMaterial } from '../src/engine/scene/runtimeMaterial';
import { StudioEnvironmentFxSection } from '../src/components/studio/StudioEnvironmentFxSection';
import { buildServicePropertyGroups } from '../src/components/studio/shell/servicePropertySchema';

const publicDir = path.resolve(__dirname, '..', 'public');

function loadExrFromDisk(relPath: string): THREE.DataTexture {
  const buf = fs.readFileSync(path.join(publicDir, relPath));
  const loader = new EXRLoader();
  const parsed = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const tex = new THREE.DataTexture(parsed.data, parsed.width, parsed.height, parsed.format, parsed.type);
  tex.flipY = false;
  return tex;
}

function makeFakeRenderer(): THREE.WebGLRenderer {
  return {
    domElement: { width: 800, height: 450 },
    shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
    setPixelRatio: vi.fn(),
    info: {
      render: { calls: 100, triangles: 25_000, lines: 0, points: 0 },
      memory: { textures: 2, geometries: 4 }
    },
    render: vi.fn()
  } as unknown as THREE.WebGLRenderer;
}

describe('R1: Lighting, Sky & Bloom Regression Suite', () => {
  it('calibrates over-bright HDR EXR textures deterministically while leaving LDR images unscaled', () => {
    const dayClearTex = loadExrFromDisk('skyboxes/day_clear/env.exr');
    const nightMoonTex = loadExrFromDisk('skyboxes/night_moon/env.exr');

    const dayScale = computeHdrIblScale(dayClearTex, 'exr');
    expect(dayScale).toBeGreaterThanOrEqual(0.24);
    expect(dayScale).toBeLessThan(0.4);
    expect(computeHdrIblScale(nightMoonTex, 'exr')).toBe(1);
    expect(computeHdrIblScale(dayClearTex, 'image')).toBe(1);

    // Float32Array HDR texture with flipY=true (upper hemisphere in first half)
    const width = 4;
    const height = 4;
    const data = new Float32Array(width * height * 4);
    for (let y = 0; y < height / 2; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = 2.0;
        data[idx + 1] = 2.0;
        data[idx + 2] = 2.0;
        data[idx + 3] = 1.0;
      }
    }
    const floatTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
    floatTex.flipY = true;
    expect(computeHdrIblScale(floatTex, 'hdr')).toBeCloseTo(0.24, 2);
  });

  it('auto-detects preset skybox format (passes undefined) and never occludes customSkyboxUrl', async () => {
    const dayProfile = computeDayNightLightProfile(STARTER_ENVIRONMENT);
    expect(dayProfile.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.65);

    const customSkyProfile = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      customSkyboxUrl: 'https://assets-game.lenout.com/sky.png',
      customSkyboxFormat: 'image'
    });
    expect(customSkyProfile.atmoOverlayOpacity).toBe(0);

    const customSkyAndColors = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      customSkyboxUrl: 'https://assets-game.lenout.com/sky.exr',
      skyZenithColor: '#1e1045'
    });
    expect(customSkyAndColors.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.95);

    const spy = vi.spyOn(skyboxLoader, 'loadSkyboxTexture').mockRejectedValueOnce(new Error('headless'));
    const env = new SceneEnvironment(new THREE.Scene(), STARTER_ENVIRONMENT);
    await env.apply(STARTER_ENVIRONMENT, makeFakeRenderer());
    expect(spy).toHaveBeenCalledWith(getSkyboxPreset('day_clear').environment, undefined);
    spy.mockRestore();
    env.dispose();
  });

  it('keeps daytime lighting calibrated and STARTER_ENVIRONMENT closed at 13 keys', () => {
    expect(Object.keys(STARTER_ENVIRONMENT)).toHaveLength(13);
    expect(STARTER_ENVIRONMENT.outdoorAmbientColor).toBe('#738499');
    expect(STARTER_ENVIRONMENT.ambientIntensity).toBe(0.5);
    expect(getSkyboxPreset('day_clear').sunIntensity).toBeLessThanOrEqual(1.6);

    const norm = normalizeEnvironmentState({ bloomThreshold: 1.75 }, isValidSkyboxId);
    expect(norm.bloomThreshold).toBe(1.75);
  });

  it('preserves HDR values in COLOR_GRADING_SHADER and clamps clouds below bloom threshold', () => {
    expect(COLOR_GRADING_SHADER.fragmentShader).toContain('max(color, 0.0)');
    expect(COLOR_GRADING_SHADER.fragmentShader).not.toContain('clamp(color, 0.0, 1.0)');
    expect(CLOUD_FRAGMENT_SHADER).toContain('col = clamp(col, 0.0, 0.95)');
    expect(DEFAULT_POST_PROCESSING_CONFIG.bloomThreshold).toBeGreaterThanOrEqual(1.1);
    expect(DEFAULT_POST_PROCESSING_CONFIG.bloomIntensity).toBe(0.25);
    expect(normalizePostProcessingConfig({ bloomThreshold: 1.9 }).bloomThreshold).toBe(1.9);
  });

  it('keeps scene bloom config untouched when applying user graphics settings', () => {
    const pipeline = new PostProcessingPipeline(
      makeFakeRenderer(),
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      { bloomEnabled: false, bloomIntensity: 0.5, bloomThreshold: 1.2 }
    );

    applySettingsToEngine(
      {
        graphicsMode: 'manual',
        qualityLevel: 10,
        shadowsEnabled: true,
        bloomEnabled: true,
        bloomIntensity: 0.7,
        fov: 60,
        masterVolume: 50,
        sfxVolume: 100,
        musicVolume: 100,
        cameraSensitivity: 1
      },
      { pipeline }
    );
    expect(pipeline.getConfig().bloomEnabled).toBe(false);
    expect(pipeline.getConfig().bloomIntensity).toBe(0.5);
    expect(pipeline.isBloomActive()).toBe(false);

    pipeline.setConfig({ bloomEnabled: true, bloomIntensity: 0.4 });
    expect(pipeline.isBloomActive()).toBe(true);
    expect(pipeline.getEffectiveBloomIntensity()).toBeCloseTo(0.8, 2);

    applyGameSettingsToSession(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 1, bloomEnabled: false },
      {
        engine: {
          getRenderer: () => null,
          getScene: () => null,
          getCamera: () => null,
          getPostProcessingPipeline: () => pipeline,
          setMaxFps: vi.fn()
        } as never,
        followCamera: null,
        runtime: null,
        canvas: null
      }
    );
    expect(pipeline.getConfig().bloomEnabled).toBe(true);
    expect(pipeline.isBloomActive()).toBe(false);
    pipeline.dispose();
  });

  it('syncs CelestialSky matrixWorld even with cloudCover=0 and ticks via updateSceneEnvironment', () => {
    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, { ...STARTER_ENVIRONMENT, cloudCover: 0 });
    const celestial = env.getCelestial();

    expect(celestial.cloudDome.visible).toBe(false);
    expect(typeof celestial.atmosphere.dome.onBeforeRender).toBe('function');

    updateSceneEnvironment(scene, 1.5, { x: 25, y: 8, z: -15 });
    const worldPos = new THREE.Vector3().setFromMatrixPosition(celestial.root.matrixWorld);
    expect(worldPos.x).toBeCloseTo(25);
    expect(worldPos.y).toBeCloseTo(8);
    expect(worldPos.z).toBeCloseTo(-15);

    env.dispose();
    updateSceneEnvironment(scene, 1.0, { x: 99, y: 99, z: 99 });
    expect(celestial.root.position.x).toBe(25);
  });

  it('balances neon emission and separates explicit plastic from undefined fallback', () => {
    const studioNeon = buildProceduralStudioMaterial(new THREE.Color('#00a2ff'), 'neon');
    expect(studioNeon.emissiveIntensity).toBeCloseTo(0.58, 2);
    expect(studioNeon.color.b).toBeLessThan(0.35);

    const rtNeon = createRuntimeMaterial(
      { material: 'neon' },
      { color: new THREE.Color('#00a2ff'), roughness: 0.3, metalness: 0.7 },
      false,
      new THREE.Color('#00a2ff')
    ) as THREE.MeshStandardMaterial;
    expect(rtNeon.emissiveIntensity).toBeCloseTo(0.58, 2);
    expect(rtNeon.color.b).toBeLessThan(0.35);

    const rtPlastic = createRuntimeMaterial(
      { material: 'plastic' },
      { color: new THREE.Color('#7c838f'), roughness: 0.35, metalness: 0.3 },
      false
    ) as THREE.MeshStandardMaterial;
    expect(rtPlastic.roughness).toBeCloseTo(0.45);
    expect(rtPlastic.metalness).toBeCloseTo(0.08);
  });

  it('aligns Studio FX UI defaults and bloomThreshold max=2 across both panels', () => {
    const html = renderToString(
      React.createElement(StudioEnvironmentFxSection, {
        environment: STARTER_ENVIRONMENT,
        onChange: () => {}
      })
    );
    expect(html).toContain('Bloom Intensity');
    expect(html).toContain('Bloom Threshold');
    expect(html).toContain('1.15');
    expect(html).toContain('max="2"');

    const groups = buildServicePropertyGroups('lighting', {
      environment: STARTER_ENVIRONMENT,
      onEnvironmentChange: () => {},
      objects: []
    });
    const thresholdRow = groups.flatMap((g) => g.rows).find((r) => r.key === 'bloomThreshold');
    expect(thresholdRow?.control.type).toBe('slider');
    if (thresholdRow?.control.type === 'slider') {
      expect(thresholdRow.control.value).toBe(1.15);
      expect(thresholdRow.control.max).toBe(2);
    }
  });
});
