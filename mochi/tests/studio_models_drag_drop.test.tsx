// Tests for the Models Library drawer (search + categories + draggable cards)
// and real 3D drag-and-drop payload instantiation onto the viewport canvas.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioModelsPanel } from '../src/components/studio/StudioModelsPanel';
import { StudioToolboxPanel } from '../src/components/studio/shell/StudioToolboxPanel';
import {
  clearStudioDropPayload,
  instantiateDroppedPayload,
  peekStudioDropPayload,
  readStudioDropPayload,
  setStudioDropPayload
} from '../src/components/studio/studioDragDrop';
import { COMMUNITY_STARTER_PREFABS } from '../src/components/studio/toolboxCommunityPrefabs';
import { DEFAULT_TERRAIN_BRUSH } from '../src/engine/studio/advancedTypes';
import type { StudioObject } from '../src/engine/studio/types';

describe('StudioModelsPanel', () => {
  it('renders search bar, categories, import trigger, and draggable 3D model cards', () => {
    const html = renderToString(
      <StudioModelsPanel token={null} onAddObject={vi.fn()} onOpenImport={vi.fn()} />
    );

    expect(html).toContain('data-testid="studio-models-panel"');
    expect(html).toContain('data-testid="studio-models-search"');
    expect(html).toContain('data-testid="studio-models-import-btn"');
    ['all', 'structure', 'nature', 'gameplay', 'community'].forEach((cat) => {
      expect(html).toContain(`data-testid="studio-models-cat-${cat}"`);
    });
    expect(html).toContain('Timber House');
    expect(html).toContain('Cyber Speeder Vehicle');
    expect(html).toContain('draggable="true"');
  });

  it('mounts inside StudioToolboxPanel when tab is models', () => {
    const html = renderToString(
      <StudioToolboxPanel
        tab="models"
        onTab={vi.fn()}
        hideTabStrip
        token={null}
        onAddObject={vi.fn()}
        brush={DEFAULT_TERRAIN_BRUSH}
        onBrushChange={vi.fn()}
        isSculpting={false}
        onToggleSculpting={vi.fn()}
        onCreateConstraint={vi.fn()}
        selectionCount={0}
        serverManifest={{
          serverScripts: [],
          remoteEvents: [],
          errors: [],
          addScript: vi.fn(),
          updateScript: vi.fn(),
          removeScript: vi.fn(),
          addEvent: vi.fn(),
          updateEvent: vi.fn(),
          removeEvent: vi.fn(),
          replaceManifest: vi.fn(),
          validate: vi.fn().mockReturnValue([])
        }}
        onApplyMaterial={vi.fn()}
      />
    );

    expect(html).toContain('3D Models Library');
    expect(html).toContain('data-testid="studio-models-panel"');
  });
});

describe('studioDragDrop payload protocol & 3D instantiation', () => {
  it('round-trips payload through memory fallback and clears cleanly', () => {
    setStudioDropPayload(null, { kind: 'kit', kitId: 'timber_house', label: 'Timber House' });
    expect(peekStudioDropPayload(null)?.label).toBe('Timber House');
    expect(readStudioDropPayload(null)).toEqual({
      kind: 'kit',
      kitId: 'timber_house',
      label: 'Timber House'
    });
    clearStudioDropPayload();
    expect(peekStudioDropPayload(null)).toBeNull();
  });

  it('drops a multi-part Map Kit model at the exact 3D world position and selects root', () => {
    const added: StudioObject[] = [];
    const onSelect = vi.fn();
    const res = instantiateDroppedPayload(
      { kind: 'kit', kitId: 'timber_house', label: 'Timber House' },
      { x: 12, y: 2, z: -8 },
      (_type, preset) => {
        if (preset) added.push(preset);
      },
      onSelect
    );

    expect(res.label).toBe('Timber House');
    expect(res.count).toBeGreaterThan(1);
    expect(added[0].position.x).toBe(12);
    expect(added[0].position.z).toBe(-8);
    expect(onSelect).toHaveBeenCalledWith([added[0].id]);
  });

  it('drops a hierarchical prefab shifted cleanly to the target world coordinates', () => {
    const speeder = COMMUNITY_STARTER_PREFABS.find((p) => p.id === 'prefab_cyber_speeder')!;
    const added: StudioObject[] = [];
    const res = instantiateDroppedPayload(
      { kind: 'prefab', entry: speeder, label: speeder.name },
      { x: 20, y: 3, z: -15 },
      (_type, preset) => {
        if (preset) added.push(preset);
      }
    );

    expect(res.count).toBe(3);
    expect(added[0].position.x).toBe(20);
    expect(added[0].position.z).toBe(-15);
    expect(added[1].position.x).toBeCloseTo(18.7, 1);
    expect(added[1].position.z).toBeCloseTo(-13.5, 1);
  });

  it('drops a 3D part flush on top of the hit surface and drops custom GLB assets', () => {
    const added: StudioObject[] = [];
    instantiateDroppedPayload(
      { kind: 'part', objectType: 'block', label: 'Cube Block' },
      { x: 4, y: 2, z: 6 },
      (_type, preset) => {
        if (preset) added.push(preset);
      }
    );
    expect(added[0].position.x).toBe(4);
    expect(added[0].position.y).toBeGreaterThan(2);
    expect(added[0].position.z).toBe(6);

    const models: StudioObject[] = [];
    instantiateDroppedPayload(
      { kind: 'asset', name: 'HeroMech', url: 'https://assets.example/mech.glb', label: 'HeroMech' },
      { x: -5, y: 0, z: 9 },
      (_type, preset) => {
        if (preset) models.push(preset);
      }
    );
    expect(models[0].type).toBe('model');
    expect(models[0].modelUrl).toBe('https://assets.example/mech.glb');
    expect(models[0].position).toEqual({ x: -5, y: 1, z: 9 });
  });
});
