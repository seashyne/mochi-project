// Verification suite for the Studio custom duotone/isometric iconography and
// UX/UI overhaul (Ribbon, Activity Rail, Explorer, Terrain Sculpt, Viewport HUD).

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioActivityRail, STUDIO_TOOLBOX_TABS } from '../src/components/studio/shell/StudioActivityRail';
import { StudioRibbon } from '../src/components/studio/shell/StudioRibbon';
import { StudioExplorerActions } from '../src/components/studio/shell/StudioExplorerActions';
import { SERVICE_ICONS } from '../src/components/studio/shell/StudioExplorerServiceRow';
import { objectTypeIcon } from '../src/components/studio/shell/objectIcons';
import { StudioTerrainTools } from '../src/components/studio/StudioTerrainTools';
import { StudioViewportOverlay } from '../src/components/studio/StudioViewportOverlay';
import { DEFAULT_TERRAIN_BRUSH, TERRAIN_MATERIAL_COLORS } from '../src/engine/studio/advancedTypes';
import { ALL_PANELS, part, ribbonActions } from './shellFixtures';

describe('Studio custom duotone/isometric iconography & UX overhaul', () => {
  it('renders token-driven duotone SVGs with aria-hidden for every object type and Explorer service', () => {
    const types = [
      'block', 'sphere', 'cylinder', 'ramp', 'corner_wedge', 'truss',
      'platform', 'coin', 'jump_pad', 'hazard', 'spawn', 'agent',
      'model', 'folder', 'terrain', 'constraint', 'particle', 'sound',
      'light', 'tool', 'seat', 'vehicle_seat'
    ] as const;

    for (const type of types) {
      const html = renderToString(<>{objectTypeIcon(type)}</>);
      expect(html, `objectTypeIcon(${type})`).toContain('<svg');
      expect(html, `objectTypeIcon(${type})`).toContain('aria-hidden="true"');
      expect(html, `objectTypeIcon(${type})`).toContain('var(--studio-');
      expect(html, `objectTypeIcon(${type})`).not.toMatch(/#[0-9a-fA-F]{3,6}/);
    }

    for (const [key, entry] of Object.entries(SERVICE_ICONS)) {
      const html = renderToString(<>{entry.icon}</>);
      expect(html, `SERVICE_ICONS[${key}]`).toContain('<svg');
      expect(html, `SERVICE_ICONS[${key}]`).toContain('aria-hidden="true"');
      expect(html, `SERVICE_ICONS[${key}]`).toContain('var(--studio-');
    }
  });

  it('keeps every Activity Rail label concise (<= 8 chars) to avoid ellipsis truncation', () => {
    for (const item of STUDIO_TOOLBOX_TABS) {
      expect(item.label.length, `rail label "${item.label}"`).toBeLessThanOrEqual(8);
    }
    const html = renderToString(
      <StudioActivityRail
        activeTab="terrain"
        toolboxOpen
        panels={ALL_PANELS}
        onSelectToolboxTab={vi.fn()}
        onTogglePanel={vi.fn()}
      />
    );
    expect(html).toContain('bg-studio-accent');
    expect(html).toContain('var(--studio-');
  });

  it('wraps Explorer action controls cleanly without clipping Part/Group/Duplicate/Delete', () => {
    const html = renderToString(
      <StudioExplorerActions
        selectedObject={part()}
        hasSelection
        onAddObject={vi.fn()}
        onGroupSelected={vi.fn()}
        onDuplicateSelection={vi.fn()}
        onDeleteSelection={vi.fn()}
      />
    );
    expect(html).toContain('flex-wrap');
    expect(html).toContain('>Part<');
    expect(html).toContain('>Group<');
    expect(html).toContain('>Duplicate<');
    expect(html).toContain('>Delete<');
  });

  it('renders brand-consistent studio-slider tracks and material swatches in StudioTerrainTools', () => {
    const html = renderToString(
      <StudioTerrainTools
        brush={DEFAULT_TERRAIN_BRUSH}
        onBrushChange={vi.fn()}
        isSculpting
        onToggleSculpting={vi.fn()}
        onAddTerrain={vi.fn()}
        onAddParticle={vi.fn()}
        onCreateConstraint={vi.fn()}
        selectionCount={2}
        waterLevel={3.2}
        onWaterLevelChange={vi.fn()}
        onGenerateBiome={vi.fn()}
        onFillMaterial={vi.fn()}
      />
    );
    expect(html).toContain('studio-slider');
    expect(html).toContain('--control-value');
    expect(html).toContain(TERRAIN_MATERIAL_COLORS.grass);
    expect(html).toContain(TERRAIN_MATERIAL_COLORS.water);
    expect(html).toContain('Brush ON');
  });

  it('renders custom tri-axis gizmo and duotone icons in StudioRibbon and StudioViewportOverlay', () => {
    const ribbonHtml = renderToString(
      <StudioRibbon activeTab="model" onTab={vi.fn()} actions={ribbonActions()} />
    );
    expect(ribbonHtml).toContain('var(--studio-type-block-rgb)');
    expect(ribbonHtml).toContain('var(--studio-accent-rgb)');

    const overlayHtml = renderToString(
      <StudioViewportOverlay
        activeGizmoMode="translate"
        onGizmoMode={vi.fn()}
        isSnapping={false}
        onToggleSnapping={vi.fn()}
        snapConfig={{ translation: 1, rotationDegrees: 15, scale: 0.25 }}
        onSnapConfig={vi.fn()}
        flyMode={false}
        onToggleFly={vi.fn()}
        onView={vi.fn()}
        onFocus={vi.fn()}
      />
    );
    expect(overlayHtml).toContain('var(--studio-success-rgb)');
    expect(overlayHtml).toContain('var(--studio-danger-rgb)');
    expect(overlayHtml).toContain('title="Translate Gizmo [W]"');
    for (const key of ['W', 'E', 'R']) {
      expect(overlayHtml).toContain(`aria-keyshortcuts="${key}"`);
    }
    const home = renderToString(<StudioRibbon activeTab="home" onTab={vi.fn()} actions={ribbonActions()} />);
    expect(home).toMatch(/<button[^>]*aria-pressed="true"[^>]*title="Move"/);
  });
});
