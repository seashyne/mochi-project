// Verification for Hybrid R2 CDN Material Catalog:
// deterministic cdn:<slug> on-demand resolution, catalog fetch & offline fallback,
// path traversal rejection, SW official-CDN caching, and StudioMaterialLibraryPanel UI.

import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildCdnMaterialPreset,
  clearCdnMaterialCache,
  isCdnMaterialId,
  loadCdnMaterialCatalog,
  registerCdnMaterialPresets,
  resolveAnyMaterialPreset
} from '../src/engine/materials/cdnMaterialCatalog';
import { isValidMaterialId } from '../src/engine/materials/materialPresets';
import { StudioMaterialLibraryPanel } from '../src/components/studio/StudioMaterialLibraryPanel';

describe('Hybrid R2 CDN Material Catalog', () => {
  beforeEach(() => {
    clearCdnMaterialCache();
  });

  it('validates cdn:<slug> ids and rejects traversal or invalid syntax', () => {
    expect(isCdnMaterialId('cdn:bricks_104')).toBe(true);
    expect(isCdnMaterialId('cdn:clay_roof_tiles-02')).toBe(true);
    expect(isValidMaterialId('cdn:bricks_104')).toBe(true);

    for (const bad of ['cdn:', 'cdn:../secret', 'cdn:a/b', 'cdn:UPPER', 'brick_red', '../../etc/passwd', null]) {
      expect(isCdnMaterialId(bad)).toBe(false);
    }
    expect(isValidMaterialId('cdn:../secret')).toBe(false);
    expect(buildCdnMaterialPreset('../evil')).toBeNull();
  });

  it('resolves bundled presets locally and cdn:<slug> presets deterministically before index loads', () => {
    const local = resolveAnyMaterialPreset('brick_red', 'https://assets-game.lenout.com');
    expect(local?.maps.color).toBe('/materials/brick_red/color.jpg');

    const remote = resolveAnyMaterialPreset('cdn:bricks_104', 'https://assets-game.lenout.com');
    expect(remote).not.toBeNull();
    expect(remote?.id).toBe('cdn:bricks_104');
    expect(remote?.maps.color).toBe('https://assets-game.lenout.com/catalog/v1/materials/bricks_104/color.jpg');
    expect(remote?.maps.normal).toBe('https://assets-game.lenout.com/catalog/v1/materials/bricks_104/normal.jpg');
    expect(remote?.maps.roughness).toBe('https://assets-game.lenout.com/catalog/v1/materials/bricks_104/roughness.jpg');
  });

  it('loads remote catalog index over CORS and resolves absolute CDN URLs', async () => {
    const fetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        version: 1,
        count: 2,
        items: [
          {
            id: 'cdn:clay_roof_tiles',
            name: 'Clay Roof Tiles',
            category: 'masonry',
            thumb: '/catalog/v1/materials/clay_roof_tiles/thumb.jpg',
            maps: {
              color: '/catalog/v1/materials/clay_roof_tiles/color.jpg',
              roughness: '/catalog/v1/materials/clay_roof_tiles/roughness.jpg'
            }
          },
          {
            id: 'cdn:../bad_entry',
            name: 'Bad',
            category: 'stone',
            maps: { color: '/evil.jpg' }
          }
        ]
      })
    })) as unknown as typeof fetch;

    const loaded = await loadCdnMaterialCatalog({
      host: 'https://assets-game.lenout.com',
      forceRefresh: true,
      fetcher
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('cdn:clay_roof_tiles');
    expect(loaded[0].thumb).toBe('https://assets-game.lenout.com/catalog/v1/materials/clay_roof_tiles/thumb.jpg');
    expect(loaded[0].maps.color).toBe('https://assets-game.lenout.com/catalog/v1/materials/clay_roof_tiles/color.jpg');
    expect(loaded[0].maps.normal).toBeUndefined();
    expect(loaded[0].maps.roughness).toBe('https://assets-game.lenout.com/catalog/v1/materials/clay_roof_tiles/roughness.jpg');

    const resolved = resolveAnyMaterialPreset('cdn:clay_roof_tiles');
    expect(resolved?.maps.normal).toBeUndefined();
  });

  it('degrades gracefully offline without throwing', async () => {
    const failingFetcher = vi.fn(async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;

    const items = await loadCdnMaterialCatalog({
      host: 'https://assets-game.lenout.com',
      forceRefresh: true,
      fetcher: failingFetcher
    });
    expect(items).toEqual([]);
  });

  it('renders merged local and CDN presets with CDN badge and source switcher in Studio panel', () => {
    const preset = buildCdnMaterialPreset('rusty_metal', 'https://assets-game.lenout.com', {
      name: 'Rusty Metal',
      category: 'metal'
    })!;
    registerCdnMaterialPresets([preset]);

    const html = renderToString(
      React.createElement(StudioMaterialLibraryPanel, {
        activeTexture: 'cdn:rusty_metal',
        onApply: () => {}
      })
    );
    expect(html).toContain('CDN +1');
    expect(html).toContain('All Sources');
    expect(html).toContain('Rusty Metal');
    expect(html).toContain('https://assets-game.lenout.com/catalog/v1/materials/rusty_metal/thumb.jpg');
  });
});
