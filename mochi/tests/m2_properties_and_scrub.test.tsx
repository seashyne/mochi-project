// Milestone M2 tests for Features #6a-#6e:
// Single-side Size edits, ScrubAxisInput mid-typing fix, Locked deduplication,
// Non-spatial filtering & Luau Script gate, and upgraded Texture Picker.

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

import {
  applySizeChange,
  getObjectLocalUnitBounds
} from '../src/engine/studio/faceResizeMath';
import { replaceSceneObjectMesh } from '../src/engine/studio/studioSceneFx';
import {
  buildObjectPropertyGroups,
  StudioObjectProperties
} from '../src/components/studio/shell/StudioObjectProperties';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { StudioPartProInspector } from '../src/components/studio/shell/StudioPartProInspector';
import { StudioSizeQuickTools } from '../src/components/studio/shell/StudioPartQuickControls';
import { ScrubAxisInput, ScrubVector3Field } from '../src/components/studio/shell/ScrubNumberField';
import { commitNumericDraft } from '../src/components/studio/shell/scrubNumberHelpers';
import { StudioTexturePickerField } from '../src/components/studio/shell/StudioTexturePickerField';
import { clearCdnMaterialCache, registerCdnMaterialPresets, buildCdnMaterialPreset } from '../src/engine/materials/cdnMaterialCatalog';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import type { StudioObjectType } from '../src/engine/studio/types';
import { part, plain } from './shellFixtures';

describe('M2 Feature 6a: Single-Side Size Edits & Unit Bounds', () => {
  it('returns exact unit bounds for coin, jump_pad, and default parts (preserving hazard 1x1x1)', () => {
    expect(getObjectLocalUnitBounds('coin').size).toEqual({ x: 0.2, y: 1, z: 1 });
    expect(getObjectLocalUnitBounds('jump_pad').size).toEqual({ x: 1.4, y: 0.21, z: 1.4 });
    expect(getObjectLocalUnitBounds('block').size).toEqual({ x: 1, y: 1, z: 1 });
    expect(getObjectLocalUnitBounds('hazard').size).toEqual({ x: 1, y: 1, z: 1 });
  });

  it('applies single-side resize on Properties Size edits without moving opposite face', () => {
    const obj = part({ position: { x: 0, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const posEdited = applySizeChange(obj, { x: 5, y: 2, z: 2 }, 'pos', 0.05);
    expect(posEdited.scale).toEqual({ x: 5, y: 2, z: 2 });
    // -X face stays locked at x = -1 -> new center = -1 + 2.5 = 1.5
    expect(posEdited.position.x).toBeCloseTo(1.5, 3);
    expect(posEdited.position.x - posEdited.scale.x / 2).toBeCloseTo(-1, 3);

    const negEdited = applySizeChange(obj, { x: 2, y: 4, z: 2 }, 'neg', 0.05);
    // +Y face stays locked at y = 2 -> new center = 2 - 2 = 0
    expect(negEdited.position.y + negEdited.scale.y / 2).toBeCloseTo(2, 3);

    const centerEdited = applySizeChange(obj, { x: 6, y: 2, z: 2 }, 'center', 0.05);
    expect(centerEdited.position).toEqual({ x: 0, y: 1, z: 0 });
    expect(centerEdited.scale.x).toBe(6);
  });

  it('handles rotated parts and coin bounds during Properties Size edits without mesh rebuild', () => {
    const rotated = part({
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 2, y: 2, z: 2 },
      rotation: { x: 0, y: Math.PI / 2, z: 0 }
    });
    const res = applySizeChange(rotated, { x: 4, y: 2, z: 2 }, 'pos', 0.05);
    expect(res.scale.x).toBe(4);
    expect(res.position.x).toBeCloseTo(0, 3);
    expect(res.position.z).toBeCloseTo(-1, 3);

    const coin = part({ type: 'coin', position: { x: 0, y: 1, z: 0 }, scale: { x: 1, y: 1, z: 1 } });
    const coinRes = applySizeChange(coin, { x: 3, y: 1, z: 1 }, 'pos', 0.05);
    // Coin x bounds are [-0.1, 0.1]; -X face at -0.1 stays fixed -> center shifts +0.2
    expect(coinRes.position.x).toBeCloseTo(0.2, 3);

    const onUpdate = vi.fn();
    const groups = buildObjectPropertyGroups(rotated, onUpdate);
    const sizeControl = groups.flatMap((g) => g.rows).find((r) => r.key === 'size')?.control;
    if (!sizeControl || sizeControl.type !== 'vector3') throw new Error('missing size control');
    sizeControl.onChange({ x: 4, y: 2, z: 2 });
    expect(onUpdate).toHaveBeenCalledWith(rotated.id, { position: res.position, scale: res.scale });

    const scene = new THREE.Scene();
    const entry = { data: rotated, mesh: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)) };
    expect(replaceSceneObjectMesh(scene, entry, { position: res.position, scale: res.scale })).toBe(false);
  });

  it('renders 1-Side +/- buttons and Anchor toggle in StudioSizeQuickTools', () => {
    const html = renderToString(
      <StudioSizeQuickTools object={part()} onUpdate={vi.fn()} anchorMode="pos" onAnchorModeChange={vi.fn()} />
    );
    const text = plain(html);
    expect(html).toContain('title="Extend only one face (+1 stud) without moving the opposite side"');
    for (const label of ['+X', '-X', '+Y', '-Y', '+Z', '-Z', '+Face', 'Center', '-Face']) {
      expect(text).toContain(label);
    }
  });
});

describe('M2 Feature 6b: ScrubAxisInput Mid-Typing & Commit Behavior', () => {
  it('commits valid 0.5 and negative drafts without premature min-clamping and reverts invalid drafts', () => {
    // Mid-typing "0" before "0.5" is buffered; on commit of "0.5", min=0.05 allows 0.5
    expect(commitNumericDraft('0.5', 2, 0.05, undefined, 2)).toBe(0.5);
    expect(commitNumericDraft('0.01', 2, 0.05, undefined, 2)).toBe(0.05);
    expect(commitNumericDraft('-3.25', 1, undefined, undefined, 2)).toBe(-3.25);
    expect(commitNumericDraft('12', 1, 5, 10, 2)).toBe(10);
    expect(commitNumericDraft('', 4, 0.05, undefined, 2)).toBe(4);
    expect(commitNumericDraft('abc', 4, 0.05, undefined, 2)).toBe(4);
    expect(Object.is(commitNumericDraft('-0', 1, undefined, undefined, 2), -0)).toBe(false);
  });

  it('preserves <input type="number"> selector on ScrubAxisInput and ScrubVector3Field', () => {
    const html = renderToString(
      <ScrubVector3Field value={{ x: 0.5, y: -2, z: 3 }} min={0.05} onChange={vi.fn()} />
    );
    expect(html).toContain('type="number"');
    expect(html).toContain('data-testid="scrub-axis-x"');
    const single = renderToString(<ScrubAxisInput value={0.5} min={0.05} onChange={vi.fn()} />);
    expect(single).toContain('type="number"');
    expect(single).toContain('value="0.5"');
  });
});

describe('M2 Feature 6c & 6d: Locked Dedupe, Non-Spatial Filtering & Script Gate', () => {
  it('removes duplicate Locked toggle from StudioPartProInspector while keeping it in QuickBar', () => {
    const proText = plain(
      renderToString(<StudioPartProInspector object={part({ locked: true })} onUpdate={vi.fn()} />)
    );
    expect(proText).not.toContain('Locked');
    expect(proText).not.toContain('Unlocked');
    expect(proText).toContain('CanTouch: On');

    const panelHtml = plain(
      renderToString(
        <StudioPropertiesPanel
          selectedObject={part({ locked: true })}
          selectedService={null}
          selectedCount={1}
          objects={[]}
          environment={STARTER_ENVIRONMENT}
          onEnvironmentChange={vi.fn()}
          onUpdateObject={vi.fn()}
        />
      )
    );
    expect(panelHtml.match(/>Locked</g)?.length ?? 0).toBe(1);
    expect(panelHtml).toContain('CanTouch: On');
  });

  it('hides Transform/Appearance/Behavior on all 7 non-spatial types and gates Luau Script button cleanly', () => {
    const nonSpatial: StudioObjectType[] = [
      'script', 'local_script', 'module_script',
      'folder', 'remote_event', 'remote_function', 'bindable_event'
    ];
    for (const type of nonSpatial) {
      const groups = buildObjectPropertyGroups(part({ id: `ns_${type}`, type }), vi.fn());
      const titles = groups.map((g) => g.title);
      expect(titles).not.toContain('Transform');
      expect(titles).not.toContain('Appearance');
      expect(titles).not.toContain('Behavior');
      expect(titles).toContain('Data');
    }

    const nonScriptable: StudioObjectType[] = ['folder', 'remote_event', 'remote_function', 'bindable_event'];
    for (const type of nonScriptable) {
      const html = renderToString(
        <StudioPropertiesPanel
          selectedObject={part({ id: `g_${type}`, type })}
          selectedService={null}
          selectedCount={1}
          objects={[]}
          environment={STARTER_ENVIRONMENT}
          onEnvironmentChange={vi.fn()}
          onUpdateObject={vi.fn()}
          onOpenInScriptEditor={vi.fn()}
        />
      );
      expect(html).not.toContain('Open in Luau Script Editor');
      expect(html).not.toContain('studio-part-quick-bar');
      expect(html).not.toContain('<textarea');
    }

    for (const type of ['script', 'local_script', 'module_script'] as StudioObjectType[]) {
      const html = renderToString(
        <StudioPropertiesPanel
          selectedObject={part({ id: `s_${type}`, type })}
          selectedService={null}
          selectedCount={1}
          objects={[]}
          environment={STARTER_ENVIRONMENT}
          onEnvironmentChange={vi.fn()}
          onUpdateObject={vi.fn()}
          onOpenInScriptEditor={vi.fn()}
        />
      );
      expect(html).toContain('Open in Luau Script Editor');
      expect(html).not.toContain('<textarea');
    }

    for (const type of ['block', 'terrain'] as StudioObjectType[]) {
      const html = renderToString(
        <StudioPropertiesPanel
          selectedObject={part({ id: `s_${type}`, type })}
          selectedService={null}
          selectedCount={1}
          objects={[]}
          environment={STARTER_ENVIRONMENT}
          onEnvironmentChange={vi.fn()}
          onUpdateObject={vi.fn()}
          onAddObject={vi.fn()}
          onOpenInScriptEditor={vi.fn()}
        />
      );
      expect(html).toContain('Add child Script under');
      expect(html).not.toContain('<textarea');
    }
  });
});

describe('M2 Feature 6e: Upgraded StudioTexturePickerField', () => {
  beforeEach(() => clearCdnMaterialCache());
  afterEach(() => clearCdnMaterialCache());

  it('renders Uploaded Textures, Local Presets, and CDN Catalog optgroups and handles custom textureUrl', () => {
    const cdnPreset = buildCdnMaterialPreset('weathered_planks', 'https://assets.tonnam.online', {
      name: 'Weathered Planks',
      category: 'wood'
    })!;
    registerCdnMaterialPresets([cdnPreset]);

    const html = renderToString(
      <StudioTexturePickerField
        object={part({ materialTexture: 'cdn:weathered_planks' })}
        onUpdate={vi.fn()}
        token={null}
      />
    );
    expect(html).toContain('label="Uploaded Textures"');
    expect(html).toContain('label="Local Presets"');
    expect(html).toContain('label="CDN Catalog"');
    expect(html).toContain('value="cdn:weathered_planks"');
    expect(html).toContain('Weathered Planks');
    expect(html).toContain('value="brick_red"');

    const uploadHtml = renderToString(
      <StudioTexturePickerField
        object={part({ textureUrl: 'https://access-assets.tonnam.online/tex.png' })}
        onUpdate={vi.fn()}
        token={null}
      />
    );
    expect(uploadHtml).toContain('Custom uploaded texture');

    const groups = buildObjectPropertyGroups(
      part({ textureUrl: 'https://access-assets.tonnam.online/tex.png' }),
      vi.fn()
    );
    const texCtrl = groups.flatMap((g) => g.rows).find((r) => r.key === 'texture')?.control;
    expect(texCtrl?.type === 'readonly' ? texCtrl.value : '').toBe('Uploaded texture');
  });
});
