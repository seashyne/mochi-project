import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLibraryPreferences } from '../src/components/studio/StudioLibraryControls';
import { StudioModelPreview } from '../src/components/studio/icons/StudioModelPreview';
import { createStudioObjectInstance } from '../src/components/studio/studioObjectFactory';
import { WORKSPACE_PRESETS } from '../src/components/studio/layout/layoutPresets';
import { findPaneByPanelId, getAllPanels } from '../src/components/studio/layout/layoutTreeOps';
import { revealStudioPanel } from '../src/components/studio/layout/revealStudioPanel';
import { MAP_KIT_CATALOG } from '../src/engine/studio/mapKitCatalog';
import { terrainTarget } from '../src/engine/studio/terrainTarget';
import { sculptTerrainAt, hoverTerrainAt } from '../src/engine/studio/studioInteraction';
import { DEFAULT_TERRAIN_BRUSH, TERRAIN_MATERIALS, TERRAIN_TOOLS } from '../src/engine/studio/advancedTypes';
import { TERRAIN_BIOMES } from '../src/engine/studio/terrainBiomesAndWater';
import { terrainLabel } from '../src/components/studio/useStudioCopy';
import { enStudio } from '../src/i18n/locales/enStudio';
import { thStudio } from '../src/i18n/locales/thStudio';
import { idStudio } from '../src/i18n/locales/idStudio';
import { zhStudio } from '../src/i18n/locales/zhStudio';
import { jaStudio } from '../src/i18n/locales/jaStudio';

describe('Studio desktop creator workflows', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps favorites separate and handles malformed or unavailable storage', () => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'a'
      ? JSON.stringify({ favorites: ['pine', false, 2], list: true }) : '{' });
    expect(readLibraryPreferences('a')).toEqual({ favorites: ['pine'], list: true });
    expect(readLibraryPreferences('b')).toEqual({ favorites: [], list: false });
    vi.stubGlobal('localStorage', undefined);
    expect(readLibraryPreferences('a')).toEqual({ favorites: [], list: false });
  });

  it('renders bounded inline SVGs for all built-in kits without loading assets', () => {
    for (const kit of MAP_KIT_CATALOG) {
      const html = renderToStaticMarkup(<StudioModelPreview payload={{ kind: 'kit', kitId: kit.id, label: kit.name }} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|Infinity|<image|<script|href=/);
    }
  });

  it('rejects untrusted fills on community previews', () => {
    const payload = { type: 'block', position: { x: 1, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: 'url(#unexpected)' };
    const html = renderToStaticMarkup(<StudioModelPreview payload={{
      kind: 'prefab', label: 'test', entry: { id: 'user', name: 'test', kind: 'model',
        description: '', creatorName: 'test', usesCount: 0, verified: false, payload }
    }} />);
    expect(html).not.toContain('unexpected');
  });

  it('can open any dock on every preset without duplicates or mutating the preset', () => {
    for (const preset of WORKSPACE_PRESETS) {
      const tree = preset.createTree();
      const original = JSON.stringify(tree);
      for (const panel of ['toolbox', 'explorer', 'properties', 'output'] as const) {
        const next = revealStudioPanel(tree, panel);
        expect(findPaneByPanelId(next, panel)?.activeTabId).toEqual(panel);
        expect(getAllPanels(next).filter(id => id === panel)).toHaveLength(1);
        expect(getAllPanels(next)).toContain('viewport');
        expect(revealStudioPanel(next, panel)).toBe(next);
      }
      expect(JSON.stringify(tree)).toEqual(original);
    }
  });

  it('edits the selected layer through an overlapping terrain mesh and rejects hidden or locked targets', () => {
    const top = createStudioObjectInstance('terrain', 'top', 1);
    const base = createStudioObjectInstance('terrain', 'base', 2);
    const camera = new THREE.PerspectiveCamera(50, 1, .1, 200);
    camera.position.set(0, 40, .01);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const canvas = { getBoundingClientRect: () => ({ top: 0, left: 0, width: 300, height: 300 }) } as HTMLCanvasElement;
    const entries = new Map([top, base].map((data, i) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 20));
      mesh.userData.id = data.id;
      mesh.position.y = i === 0 ? 5 : 0;
      mesh.updateMatrixWorld();
      return [data.id, { mesh, data }];
    }));
    expect(terrainTarget([top, base], 'base')).toBe(base);
    expect(hoverTerrainAt(camera, entries, canvas, 150, 150, 'base')).toBeTruthy();
    const stroke = () => sculptTerrainAt(camera, entries, canvas, 150, 150, DEFAULT_TERRAIN_BRUSH, 'base');
    expect(stroke()?.id).toBe('base');
    base.locked = true;
    expect(stroke()).toBeNull();
    expect(terrainTarget([top, base], null)).toBe(top);
    top.visible = false;
    expect(terrainTarget([top, base], null)).toBeUndefined();
    expect(hoverTerrainAt(camera, entries, canvas, 150, 150, 'top')).toBeNull();
  });

  it('has localized terrain tools, material names and biome choices', () => {
    for (const t of [thStudio, enStudio, jaStudio, zhStudio, idStudio]) {
      for (const id of [...TERRAIN_MATERIALS, ...TERRAIN_TOOLS, ...TERRAIN_BIOMES.map(item => item.id)]) {
        expect(terrainLabel(t, id)).toBeTruthy();
      }
      expect(t.terrainReplace).toContain('{name}');
      expect(t.libraryAdded).toContain('{name}');
    }
  });
});
