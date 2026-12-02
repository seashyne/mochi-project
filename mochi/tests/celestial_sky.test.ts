// Verification for Celestial Sky (Sun disc + halo, 8-phase Lunar Moon disc,
// animated 3D Cloud Dome), bundled celestial textures, EnvironmentState coercion,
// StudioEnvironmentPanel UI controls, and Lua Lighting API.

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CELESTIAL_MOON_PHASES_URL,
  CELESTIAL_SUN_URL,
  computeMoonVector,
  computeSunVector,
  moonPhaseIndex,
  moonPhaseLabel
} from '../src/engine/environment/celestialSky';
import {
  normalizeEnvironmentState,
  STARTER_ENVIRONMENT
} from '../src/engine/environment/environmentTypes';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import { environmentPatchForClockTime } from '../src/engine/environment/timeOfDay';
import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { createLightingApi } from '../src/engine/runtime/luaLightingApi';
import { StudioEnvironmentFxSection } from '../src/components/studio/StudioEnvironmentFxSection';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { buildServicePropertyGroups } from '../src/components/studio/shell/servicePropertySchema';

const publicDir = path.resolve(__dirname, '..', 'public');

describe('Celestial Sky: Sun, Moon Phases, and Animated 3D Clouds', () => {
  it('ships compact sun.png, moon.png, and 8-frame moon_phases.png on disk', () => {
    for (const rel of [CELESTIAL_SUN_URL, CELESTIAL_MOON_PHASES_URL, '/skyboxes/celestial/moon.png']) {
      const full = path.join(publicDir, rel.replace(/^\//, ''));
      expect(fs.existsSync(full), `missing ${rel}`).toBe(true);
      const size = fs.statSync(full).size;
      expect(size).toBeGreaterThan(1024);
      expect(size).toBeLessThan(250 * 1024);
    }
  });

  it('positions Sun overhead at midday and Moon overhead at midnight', () => {
    const noon = { ...STARTER_ENVIRONMENT, ...environmentPatchForClockTime(12) };
    const noonSun = computeSunVector(noon.sunAzimuth, noon.sunElevation);
    const noonMoon = computeMoonVector(noon);
    expect(noonSun.y).toBeGreaterThan(0.9);
    expect(noonMoon.y).toBeLessThan(-0.5);

    const midnight = { ...STARTER_ENVIRONMENT, skyboxId: 'night_moon' as const, ...environmentPatchForClockTime(0) };
    const midnightMoon = computeMoonVector(midnight);
    expect(midnightMoon.y).toBeGreaterThan(0.8);
  });

  it('maps lunar phase 0..1 across all 8 named phases cleanly', () => {
    expect(moonPhaseIndex(0)).toBe(0);
    expect(moonPhaseLabel(0)).toBe('New Moon');
    expect(moonPhaseLabel(0.5)).toBe('Full Moon');
    expect(moonPhaseIndex(1)).toBe(7);
    expect(moonPhaseLabel(1)).toBe('Waning Crescent');
  });

  it('mounts Sun, Moon, and Cloud Dome inside SceneEnvironment and animates cloud drift', () => {
    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
    const celestial = env.getCelestial();

    expect(scene.getObjectByName('CelestialSkyRoot')).toBe(celestial.root);
    expect(celestial.sunSprite.visible).toBe(true);
    expect(celestial.cloudDome.visible).toBe(true);

    // Cloud dome drifts smoothly with update(dt) and follows camera X/Y/Z
    env.update(2.0, { x: 40, y: 12, z: -25 });
    expect(celestial.getCloudTime()).toBeCloseTo(2.0, 3);
    expect(celestial.root.position.x).toBe(40);
    expect(celestial.root.position.y).toBe(12);
    expect(celestial.root.position.z).toBe(-25);

    // Switching to night_moon hides sun and reveals moon
    env.applyLighting({
      ...STARTER_ENVIRONMENT,
      skyboxId: 'night_moon',
      cloudCover: 0,
      moonPhase: 0.5
    });
    expect(celestial.sunSprite.visible).toBe(false);
    expect(celestial.moonSprite.visible).toBe(true);
    expect(celestial.cloudDome.visible).toBe(false);

    // Disabling celestial hides entire root cleanly
    env.applyLighting({ ...STARTER_ENVIRONMENT, celestialEnabled: false });
    expect(celestial.root.visible).toBe(false);

    env.dispose();
    expect(scene.getObjectByName('CelestialSkyRoot')).toBeUndefined();
  });

  it('coerces optional celestial & cloud fields and updates live via Lua Lighting API', () => {
    const normalized = normalizeEnvironmentState(
      {
        celestialEnabled: true,
        cloudCover: 1.8,
        cloudSpeed: -2,
        moonPhase: 0.25,
        sunSize: 9,
        moonSize: 0.01
      },
      isValidSkyboxId
    );
    expect(normalized.cloudCover).toBe(1);
    expect(normalized.cloudSpeed).toBe(0);
    expect(normalized.moonPhase).toBe(0.25);
    expect(normalized.sunSize).toBe(3);
    expect(normalized.moonSize).toBe(0.2);

    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
    const lighting = createLightingApi({ environment: env, state: STARTER_ENVIRONMENT });
    lighting.CloudCover = 0.8;
    lighting.CloudSpeed = 2.5;
    lighting.MoonPhase = 0.75;
    lighting.CelestialEnabled = false;

    expect(lighting.CloudCover).toBe(0.8);
    expect(lighting.CloudSpeed).toBe(2.5);
    expect(lighting.MoonPhase).toBe(0.75);
    expect(lighting.CelestialEnabled).toBe(false);
    expect(env.getCelestial().root.visible).toBe(false);
    env.dispose();
  });

  it('renders Sun, Moon & Clouds controls in both StudioEnvironmentFxSection and live Studio Sky Properties', () => {
    const html = renderToString(
      React.createElement(StudioEnvironmentFxSection, {
        environment: { ...STARTER_ENVIRONMENT, cloudCover: 0.6, moonPhase: 0.5 },
        onChange: () => {}
      })
    );
    expect(html).toContain('Sun, Moon &amp; Clouds');
    expect(html).toContain('Cloud Cover');
    expect(html).toContain('Moon Phase (Full Moon)');
    expect(html).toContain('Sun Size');
    expect(html).toContain('Moon Size');

    const skyGroups = buildServicePropertyGroups('sky', {
      environment: STARTER_ENVIRONMENT,
      onEnvironmentChange: () => {},
      objects: []
    });
    const keys = skyGroups.flatMap((g) => g.rows).map((r) => r.key);
    expect(keys).toEqual(
      expect.arrayContaining(['celestialEnabled', 'cloudCover', 'cloudSpeed', 'moonPhase', 'sunSize', 'moonSize'])
    );
  });

  it('configures 2048px soft shadows, mutes Studio fallback lights, and transitions Day -> Sunset -> Night Starfield', () => {
    const scene = new THREE.Scene();
    const legacyAmb = new THREE.AmbientLight(0xffffff, 1.8);
    legacyAmb.name = 'StudioFallbackAmbient';
    const legacySun = new THREE.DirectionalLight(0xffffff, 2.3);
    legacySun.name = 'StudioFallbackSun';
    scene.add(legacyAmb, legacySun);

    const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
    expect(legacyAmb.visible).toBe(false);
    expect(legacySun.visible).toBe(false);

    const sun = env.getSun();
    expect(sun.castShadow).toBe(true);
    expect(sun.shadow.mapSize.width).toBe(2048);
    expect(sun.shadow.mapSize.height).toBe(2048);
    expect(sun.shadow.camera.right - sun.shadow.camera.left).toBeGreaterThanOrEqual(120);

    // Midday: bright sky, stars hidden
    const dayProfile = computeDayNightLightProfile({ ...STARTER_ENVIRONMENT, ...environmentPatchForClockTime(12) });
    expect(dayProfile.dayFactor).toBeGreaterThan(0.95);
    expect(dayProfile.starVisibility).toBe(0);

    // Sunset (18:00): warm golden sunset glow
    const sunsetProfile = computeDayNightLightProfile({ ...STARTER_ENVIRONMENT, ...environmentPatchForClockTime(18) });
    expect(sunsetProfile.sunsetFactor).toBeGreaterThan(0.7);
    expect(sunsetProfile.sunColor.r).toBeGreaterThan(sunsetProfile.sunColor.b);

    // Midnight (00:00): moonlit shadows + twinkling 900-star starfield visible
    const midnightState = { ...STARTER_ENVIRONMENT, ...environmentPatchForClockTime(0) };
    env.applyLighting(midnightState);
    expect(env.getCelestial().atmosphere.stars.visible).toBe(true);
    expect(env.getCelestial().atmosphere.stars.geometry.attributes.position.count).toBe(900);
    expect(env.getSun().position.y).toBeGreaterThan(30); // casts moonlight shadows from above!
    expect(env.getSun().color.b).toBeGreaterThan(env.getSun().color.r);

    env.dispose();
  });

  it('supports full Custom Sky design (zenith/horizon/cloud colors, starIntensity, presets, and Lua API)', () => {
    const customState = normalizeEnvironmentState(
      {
        skyZenithColor: '#1E1045',
        skyHorizonColor: '#7C3AED',
        cloudColor: '#C084FC',
        starIntensity: 1.8
      },
      isValidSkyboxId
    );
    expect(customState.skyZenithColor).toBe('#1e1045');
    expect(customState.skyHorizonColor).toBe('#7c3aed');
    expect(customState.cloudColor).toBe('#c084fc');
    expect(customState.starIntensity).toBe(1.8);

    const profile = computeDayNightLightProfile(customState);
    expect('#' + profile.zenithColor.getHexString()).toBe('#1e1045');
    expect('#' + profile.horizonColor.getHexString()).toBe('#7c3aed');
    expect(profile.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.95);
    expect(profile.starVisibility).toBeGreaterThan(0.5);

    const noStarsNight = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      skyboxId: 'night_stars',
      starIntensity: 0
    });
    expect(noStarsNight.starVisibility).toBe(0);

    // Live Properties panel renders one-click Atmosphere Presets & Custom Sky rows
    const panelHtml = renderToString(
      React.createElement(StudioPropertiesPanel, {
        selectedObject: null,
        selectedService: 'sky',
        selectedCount: 0,
        objects: [],
        environment: customState,
        onEnvironmentChange: () => {},
        onEnvironmentReset: () => {},
        onUpdateObject: () => {}
      })
    );
    expect(panelHtml).toContain('Atmosphere Presets');
    expect(panelHtml).toContain('Nebula Sky');
    expect(panelHtml).toContain('Custom Sky');
    expect(panelHtml).toContain('SkyZenithColor');
    expect(panelHtml).toContain('StarIntensity');

    // Lua Lighting API sets and clears custom sky overrides cleanly
    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
    const lighting = createLightingApi({ environment: env, state: STARTER_ENVIRONMENT });
    lighting.SkyZenithColor = '#2e1065';
    lighting.SkyHorizonColor = '#f472b6';
    lighting.CloudColor = '#fbcfe8';
    lighting.StarIntensity = 1.6;
    expect(lighting.SkyZenithColor).toBe('#2e1065');
    expect(lighting.StarIntensity).toBe(1.6);
    expect(env.getCelestial().atmosphere.stars.visible).toBe(true);

    lighting.SkyZenithColor = '';
    lighting.SkyHorizonColor = '';
    expect(lighting.SkyZenithColor).toBe('');
    env.dispose();
  });
});
