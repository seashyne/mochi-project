// Unit tests for StudioActivityRail, Toolbox hideTabStrip mode, and StudioEditorShell rail integration.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioActivityRail, STUDIO_TOOLBOX_TABS } from '../src/components/studio/shell/StudioActivityRail';
import { StudioEditorShell } from '../src/components/studio/shell/StudioEditorShell';
import { StudioToolboxPanel } from '../src/components/studio/shell/StudioToolboxPanel';
import { DEFAULT_TERRAIN_BRUSH } from '../src/engine/studio/advancedTypes';
import { ALL_PANELS, menuActions, ribbonActions } from './shellFixtures';

describe('StudioActivityRail', () => {
  it('renders all eight compact tool items without borders or divider lines', () => {
    const html = renderToString(
      <StudioActivityRail
        activeTab="map"
        toolboxOpen
        panels={ALL_PANELS}
        onSelectToolboxTab={vi.fn()}
        onTogglePanel={vi.fn()}
        onOpenCustomizer={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="studio-activity-rail"');
    expect(html).toContain('w-12');
    expect(html).not.toContain('border-studio-border');
    expect(html).not.toContain('border-e');
    expect(html).not.toContain('border-t');

    for (const item of STUDIO_TOOLBOX_TABS) {
      expect(html).toContain(`data-testid="studio-rail-${item.id}"`);
      expect(html).toContain(`>${item.label}<`);
    }
    expect(html).toContain('data-testid="studio-rail-customizer"');
  });

  it('marks only the active tool as pressed when toolbox is open', () => {
    const html = renderToString(
      <StudioActivityRail
        activeTab="terrain"
        toolboxOpen
        panels={{ toolbox: true, explorer: false, properties: false, output: false }}
        onSelectToolboxTab={vi.fn()}
        onTogglePanel={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="studio-rail-terrain" aria-pressed="true"');
    expect(html).toContain('data-testid="studio-rail-map" aria-pressed="false"');
    expect(html.split('aria-pressed="true"').length - 1).toBe(1);
    expect(html).not.toContain('data-testid="studio-rail-customizer"');
  });

  it('marks no tool as active when toolbox is collapsed', () => {
    const html = renderToString(
      <StudioActivityRail
        activeTab="insert"
        toolboxOpen={false}
        panels={{ toolbox: false, explorer: false, properties: false, output: false }}
        onSelectToolboxTab={vi.fn()}
        onTogglePanel={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="studio-rail-insert" aria-pressed="false"');
    expect(html).not.toContain('aria-pressed="true"');
  });

  it('reflects dock panel visibility on the bottom utility toggles', () => {
    const html = renderToString(
      <StudioActivityRail
        activeTab="map"
        toolboxOpen={false}
        panels={{ toolbox: false, explorer: true, properties: false, output: true }}
        onSelectToolboxTab={vi.fn()}
        onTogglePanel={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="studio-rail-dock-explorer" aria-pressed="true"');
    expect(html).toContain('data-testid="studio-rail-dock-properties" aria-pressed="false"');
    expect(html).toContain('data-testid="studio-rail-dock-output" aria-pressed="true"');
  });
});

describe('StudioToolboxPanel with hideTabStrip', () => {
  it('replaces the inline tab grid with a compact section header', () => {
    const html = renderToString(
      <StudioToolboxPanel
        tab="insert"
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

    expect(html).toContain('data-testid="studio-toolbox-section-header"');
    expect(html).toContain('Elements &amp; Parts');
    expect(html).not.toContain('studio-toolbox-grid');
  });
});

describe('StudioEditorShell with activity rail', () => {
  it('mounts the left activity rail alongside the dock container when toolboxTab is supplied', () => {
    const html = renderToString(
      <StudioEditorShell
        documentName="Doc"
        isDirty={false}
        panels={ALL_PANELS}
        ribbonTab="home"
        onRibbonTab={vi.fn()}
        ribbonActions={ribbonActions()}
        menuActions={menuActions()}
        toolboxTab="materials"
        onSelectToolboxTab={vi.fn()}
        toolbox={<span>TOOLBOX_SLOT</span>}
        viewport={<span>VIEWPORT_SLOT</span>}
        explorer={<span>EXPLORER_SLOT</span>}
        properties={<span>PROPERTIES_SLOT</span>}
        output={<span>OUTPUT_SLOT</span>}
        status={{
          partCount: 3,
          selectionLabel: null,
          clockLabel: '12:00',
          skyLabel: 'Noon',
          isDirty: false,
          onCommand: vi.fn()
        }}
      />
    );

    expect(html).toContain('data-testid="studio-activity-rail"');
    expect(html).toContain('data-testid="studio-rail-materials" aria-pressed="true"');
    expect(html).toContain('VIEWPORT_SLOT');
  });
});
