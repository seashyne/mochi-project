// Verification for Remote R2 CDN Skybox Catalog: deterministic cdn:<slug>
// resolution, path-traversal safety, CORS index loading, night/sunset lighting
// detection, and Studio SkyboxPickerField rendering.

import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCdnSkyboxPreset,
  clearCdnSkyboxCache,
  isCdnSkyboxId,
  loadCdnSkyboxCatalog,
  registerCdnSkyboxPresets
} from '../src/engine/environment/cdnSkyboxCatalog';
import {
  normalizeEnvironmentState,
  STARTER_ENVIRONMENT
} from '../src/engine/environment/environmentTypes';
import { getSkyboxPreset, isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { SkyboxPickerField } from '../src/components/studio/shell/SkyboxPickerField';

describe('CDN Skybox Catalog (PureSky 1K HDRI on R2)', () => {
  afterEach(() => {
    clearCdnSkyboxCache();
  });

  it('validates cdn:<slug> skybox IDs and rejects traversal or injection payloads', () => {
    expect(isCdnSkyboxId('cdn:belfast_sunset')).toBe(true);
    expect(isValidSkyboxId('cdn:qwantani_night')).toBe(true);
    expect(isCdnSkyboxId('cdn:../../etc/passwd')).toBe(false);
    expect(isCdnSkyboxId('cdn:javascript:alert(1)')).toBe(false);
    expect(isValidSkyboxId('cdn:bad/slug')).toBe(false);
    expect(isValidSkyboxId('cdn:')).toBe(false);
  });

  it('resolves cdn:<slug> deterministically even before index.json finishes loading', () => {
    const sunset = getSkyboxPreset('cdn:belfast_sunset');
    expect(sunset.id).toBe('cdn:belfast_sunset');
    expect(sunset.environment).toBe('https://assets-game.lenout.com/catalog/v1/skyboxes/belfast_sunset/env.exr');
    expect(sunset.preview).toBe('https://assets-game.lenout.com/catalog/v1/skyboxes/belfast_sunset/preview.jpg');

    const normalized = normalizeEnvironmentState({ skyboxId: 'cdn:qwantani_night' }, isValidSkyboxId);
    expect(normalized.skyboxId).toBe('cdn:qwantani_night');
  });

  it('activates night starfield and sunset golden lighting for CDN night & sunset skyboxes', () => {
    const nightProfile = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      skyboxId: 'cdn:qwantani_night'
    });
    expect(nightProfile.isNight).toBe(true);
    expect(nightProfile.starVisibility).toBeGreaterThan(0.8);

    const sunsetProfile = computeDayNightLightProfile({
      ...STARTER_ENVIRONMENT,
      skyboxId: 'cdn:belfast_sunset'
    });
    expect(sunsetProfile.sunsetFactor).toBeGreaterThanOrEqual(0.8);
    expect(sunsetProfile.sunColor.r).toBeGreaterThan(sunsetProfile.sunColor.b);
  });

  it('fetches index.json over CORS and degrades gracefully when offline', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        version: 1,
        items: [
          {
            id: 'cdn:table_mountain_2',
            label: 'Table Mountain',
            category: 'day',
            environment: '/catalog/v1/skyboxes/table_mountain_2/env.exr',
            preview: '/catalog/v1/skyboxes/table_mountain_2/preview.jpg',
            exposure: 1.0,
            sunIntensity: 2.2,
            sunColor: '#fff6e6',
            ambientIntensity: 0.66,
            fogColor: '#aec5da',
            fogDensity: 0.0026
          }
        ]
      })
    })) as unknown as typeof fetch;

    const loaded = await loadCdnSkyboxCatalog({ host: 'https://assets-game.lenout.com', fetcher });
    expect(loaded).toHaveLength(1);
    expect(loaded[0].label).toBe('Table Mountain');
    expect(getSkyboxPreset('cdn:table_mountain_2').label).toBe('Table Mountain');

    clearCdnSkyboxCache();
    const failingFetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const offline = await loadCdnSkyboxCatalog({ host: 'https://assets-game.lenout.com', fetcher: failingFetch });
    expect(offline).toEqual([]);
  });

  it('renders both local bundled skyboxes and PureSky CDN thumbnails in SkyboxPickerField', () => {
    const preset = buildCdnSkyboxPreset('belfast_sunset', 'https://assets-game.lenout.com', {
      label: 'Belfast Sunset',
      category: 'sunset'
    });
    if (preset) registerCdnSkyboxPresets([preset]);

    const html = renderToString(
      React.createElement(SkyboxPickerField, {
        value: 'cdn:belfast_sunset',
        onChange: () => {}
      })
    );
    expect(html).toContain('Clear Day');
    expect(html).toContain('PureSky CDN (1)');
    expect(html).toContain('Belfast Sunset (CDN HDRI)');
    expect(html).toContain('>CDN<');
  });
});
