// Opaque-box E2E tests for F1 (R1): Studio & Playtest lighting calibration,
// selective HDR bloom, color grading preservation, visible sky/clouds, and materials.

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import {
  STARTER_ENVIRONMENT,
  normalizeEnvironmentState,
  type EnvironmentState
} from '../src/engine/environment/environmentTypes';
import { getSkyboxPreset, isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { AtmosphereSkyLayer, computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { CLOUD_FRAGMENT_SHADER } from '../src/engine/environment/cloudShaders';
import * as skyLoader from '../src/engine/environment/skyboxTextureLoader';
import {
  PostProcessingPipeline,
  DEFAULT_POST_PROCESSING_CONFIG,
  COLOR_GRADING_SHADER
} from '../src/engine/rendering/PostProcessingPipeline';
import { applySettingsToEngine, type EngineSettingsValues } from '../src/engine/runtime/applyEngineSettings';
import { buildProceduralStudioMaterial, STUDIO_MATERIAL_CATALOG } from '../src/engine/studio/proceduralMaterials';
import { createRuntimeMaterial } from '../src/engine/scene/runtimeMaterial';
import { StudioEnvironmentFxSection } from '../src/components/studio/StudioEnvironmentFxSection';
import { buildServicePropertyGroups } from '../src/components/studio/shell/servicePropertySchema';
import { createFakeRenderer } from './e2e_r1_r4_helpers';

describe('E2E F1 (R1): Lighting, Selective Bloom & Sky Rendering', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Tier 1: Happy Path Requirements', () => {
    it('T1-F1-1: starter environment and daytime preset avoid washed-out whiteout defaults', () => {
      const preset = getSkyboxPreset(STARTER_ENVIRONMENT.skyboxId);
      expect(STARTER_ENVIRONMENT.exposure).toBeLessThanOrEqual(1.0);
      expect(STARTER_ENVIRONMENT.ambientIntensity).toBeLessThanOrEqual(0.65);
      // Ground bounce must not be pure #ffffff whiteout under daytime sun
      expect(STARTER_ENVIRONMENT.outdoorAmbientColor.toLowerCase()).not.toBe('#ffffff');
      expect(preset.sunIntensity).toBeLessThanOrEqual(2.2);
      expect(DEFAULT_POST_PROCESSING_CONFIG.bloomThreshold).toBeGreaterThanOrEqual(1.1);
    });

    it('T1-F1-2: daytime atmosphere renders visible blue sky and advances cloud dome with camera sync', () => {
      const scene = new THREE.Scene();
      const env = new SceneEnvironment(scene, { ...STARTER_ENVIRONMENT, sunElevation: 55, cloudCover: 0.5 });
      const profile = computeDayNightLightProfile(env.getState());

      expect(profile.isNight).toBe(false);
      expect(profile.zenithColor.b).toBeGreaterThan(profile.zenithColor.r);
      expect(profile.horizonColor.b).toBeGreaterThan(profile.horizonColor.r);
      // Daytime sky overlay must be strong enough (>= 0.25) so HDR white sky does not wash out blue sky
      expect(profile.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.25);

      const celestial = env.getCelestial();
      const beforeTime = celestial.getCloudTime();
      env.update(0.05, { x: 18, y: 6, z: -24 });

      expect(celestial.getCloudTime()).toBeGreaterThan(beforeTime);
      expect(celestial.root.position.x).toBeCloseTo(18, 4);
      expect(celestial.root.position.y).toBeCloseTo(6, 4);
      expect(celestial.root.position.z).toBeCloseTo(-24, 4);
      expect(celestial.cloudDome.visible).toBe(true);
      env.dispose();
    });

    it('T1-F1-3: color grading shader preserves HDR headroom instead of clamping to [0,1]', () => {
      expect(COLOR_GRADING_SHADER.fragmentShader).not.toContain('clamp(color, 0.0, 1.0)');
      expect(DEFAULT_POST_PROCESSING_CONFIG.bloomIntensity).toBeLessThanOrEqual(0.45);
      expect(DEFAULT_POST_PROCESSING_CONFIG.bloomThreshold).toBeGreaterThanOrEqual(1.1);
    });

    it('T1-F1-4: engine settings bridge does not clobber scene EnvironmentState bloom settings', () => {
      const renderer = createFakeRenderer();
      const pipeline = new PostProcessingPipeline(
        renderer,
        new THREE.Scene(),
        new THREE.PerspectiveCamera(),
        { bloomEnabled: false, bloomIntensity: 0.25, bloomThreshold: 1.2 }
      );
      const userSettings: EngineSettingsValues = {
        graphicsMode: 'manual',
        qualityLevel: 8,
        shadowsEnabled: true,
        bloomEnabled: true,
        bloomIntensity: 0.8,
        fov: 65,
        masterVolume: 70,
        sfxVolume: 90,
        musicVolume: 75,
        cameraSensitivity: 1.0
      };

      applySettingsToEngine(userSettings, { renderer, pipeline }, 1);
      // Scene explicitly disabled bloom and configured 0.25 intensity: settings bridge must not overwrite it to true / 0.8
      expect(pipeline.getConfig().bloomEnabled).toBe(false);
      expect(pipeline.getConfig().bloomIntensity).toBeCloseTo(0.25, 2);
      pipeline.dispose();
    });

    it('T1-F1-5: neon and plastic materials balance emissive glow without blinding SpawnLocation halo', () => {
      const neonMeta = STUDIO_MATERIAL_CATALOG.find((m) => m.value === 'neon');
      const plasticMeta = STUDIO_MATERIAL_CATALOG.find((m) => m.value === 'plastic');
      expect(neonMeta).toBeDefined();
      expect(plasticMeta).toBeDefined();
      expect(neonMeta!.emissiveIntensity).toBeLessThanOrEqual(0.75);

      const studioNeon = buildProceduralStudioMaterial(new THREE.Color('#00a2ff'), 'neon');
      expect(studioNeon.emissiveIntensity).toBeLessThanOrEqual(0.75);

      const runtimeNeon = createRuntimeMaterial(
        { material: 'neon' },
        { color: 0x00a2ff },
        false,
        new THREE.Color('#00a2ff')
      ) as THREE.MeshStandardMaterial;
      expect(runtimeNeon.emissiveIntensity).toBeLessThanOrEqual(0.75);

      const runtimePlastic = createRuntimeMaterial(
        { material: 'plastic' },
        { color: 0x3b82f6, roughness: 0.9, metalness: 0.5 },
        false
      ) as THREE.MeshStandardMaterial;
      expect(runtimePlastic.roughness).toBeCloseTo(plasticMeta!.roughness, 2);
      expect(runtimePlastic.metalness).toBeCloseTo(plasticMeta!.metalness, 2);
    });
  });

  describe('Tier 2: Boundary, Shader & Configuration Edge Cases', () => {
    it('T2-F1-1: normalizeEnvironmentState preserves selective HDR bloomThreshold (> 1.0) and clamps invalid values', () => {
      const normalized = normalizeEnvironmentState(
        {
          ...STARTER_ENVIRONMENT,
          bloomEnabled: true,
          bloomThreshold: 1.35,
          bloomIntensity: 0.3,
          exposure: 99,
          fogDensity: -1
        },
        isValidSkyboxId
      );
      expect(normalized.bloomThreshold).toBeCloseTo(1.35, 2);
      expect(normalized.exposure).toBeLessThanOrEqual(4);
      expect(normalized.fogDensity).toBe(0);

      const extreme = normalizeEnvironmentState(
        { bloomThreshold: 99, exposure: Number.NaN, sunElevation: -999 },
        isValidSkyboxId
      );
      expect(extreme.bloomThreshold).toBeLessThanOrEqual(2.0);
      expect(extreme.exposure).toBe(STARTER_ENVIRONMENT.exposure);
      expect(extreme.sunElevation).toBeGreaterThanOrEqual(-10);
    });

    it('T2-F1-2: SceneEnvironment.apply auto-detects preset format when customSkyboxUrl is absent and reports loader errors', async () => {
      const loadSpy = vi.spyOn(skyLoader, 'loadSkyboxTexture').mockRejectedValue(new Error('network fail'));
      const scene = new THREE.Scene();
      const env = new SceneEnvironment(scene, { ...STARTER_ENVIRONMENT, skyboxId: 'day_clear' });
      const renderer = createFakeRenderer();
      const onError = vi.fn();

      await env.apply(env.getState(), renderer, { onError });
      expect(loadSpy).toHaveBeenCalledTimes(1);
      // Second arg must be undefined so loadSkyboxTexture auto-detects .exr / .hdr / .jpg instead of forcing 'exr'
      expect(loadSpy.mock.calls[0][1]).toBeUndefined();
      expect(onError).toHaveBeenCalledTimes(1);
      env.dispose();
    });

    it('T2-F1-3: sky and cloud GLSL fragment shaders clamp/tonemap linear output below bloom blowout', () => {
      const atmo = new AtmosphereSkyLayer();
      const atmoMat = atmo.dome.material as THREE.ShaderMaterial;
      expect(atmoMat.fragmentShader).toMatch(/clamp\s*\(|min\s*\(/);
      expect(CLOUD_FRAGMENT_SHADER).toMatch(/clamp\s*\(\s*col\s*,|min\s*\(\s*col\s*,/);
      atmo.dispose();
    });

    it('T2-F1-4: PostProcessingPipeline throttles bloom above WebGL2 budget and bypasses composer when neutral', () => {
      const renderer = createFakeRenderer(800, 450, 120, 40_000);
      const pipeline = new PostProcessingPipeline(
        renderer,
        new THREE.Scene(),
        new THREE.PerspectiveCamera(),
        { bloomEnabled: false, contrast: 1, saturation: 1, tintColor: '#ffffff' }
      );
      pipeline.render();
      expect(renderer.render).toHaveBeenCalledTimes(1);

      pipeline.setConfig({ bloomEnabled: true, bloomIntensity: 0.4, bloomThreshold: 1.2 });
      expect(pipeline.isBloomActive()).toBe(true);
      expect(
        pipeline.evaluateBudget({ drawCalls: 1800, triangles: 1_700_000, lines: 0, points: 0, textures: 2, geometries: 4 })
      ).toBe(false);
      expect(pipeline.isBloomActive()).toBe(false);
      pipeline.dispose();
    });

    it('T2-F1-5: Lighting service schema and EnvironmentFx UI share aligned bloom defaults and selective threshold range', () => {
      const onChange = vi.fn();
      const env: EnvironmentState = { ...STARTER_ENVIRONMENT };
      const groups = buildServicePropertyGroups('lighting', {
        environment: env,
        onEnvironmentChange: onChange,
        objects: []
      });
      const appearance = groups.find((g) => g.title === 'Appearance')?.rows ?? [];
      const thresholdRow = appearance.find((r) => r.key === 'bloomThreshold');
      const bloomToggleRow = appearance.find((r) => r.key === 'bloomEnabled');

      expect(thresholdRow?.control.type).toBe('slider');
      if (thresholdRow?.control.type === 'slider') {
        expect(thresholdRow.control.max).toBeGreaterThanOrEqual(2);
      }

      const fxHtml = renderToString(
        React.createElement(StudioEnvironmentFxSection, { environment: env, onChange })
      );
      expect(fxHtml).toContain('Bloom Glow FX');
      // UI toggle and property schema must agree on initial bloomEnabled state
      const fxBloomActive = fxHtml.includes('Bloom Intensity');
      if (bloomToggleRow?.control.type === 'toggle') {
        expect(bloomToggleRow.control.value).toBe(fxBloomActive);
      }
    });
  });
});
