// Tests for Global Command Palette (Ctrl+K), Quick Insert (Ctrl+I),
// hierarchy-aware Explorer filtering, Next-Gen Top Bar, and searchable Object Palette.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { buildPaletteEntries, filterPaletteEntries } from '../src/components/studio/shell/commandPaletteCatalog';
import { StudioCommandPalette } from '../src/components/studio/shell/StudioCommandPalette';
import { StudioMenuBar } from '../src/components/studio/shell/StudioMenuBar';
import { StudioObjectPalette } from '../src/components/studio/StudioObjectPalette';
import { computeExplorerVisibility } from '../src/components/studio/shell/explorerFilter';
import { ALL_PANELS, menuActions, part, ribbonActions } from './shellFixtures';

describe('Command palette catalog & ranking', () => {
  const objects = [
    part({ id: 'obj_tower', name: 'CastleTower', type: 'model' }),
    part({ id: 'obj_coin', name: 'GoldenCoin', type: 'coin', parentId: 'obj_tower' }),
    part({ id: 'obj_script', name: 'DoorLogic', type: 'block', luaScript: 'print("open")' })
  ];

  it('indexes objects, insertable parts, commands and tool views', () => {
    const entries = buildPaletteEntries({
      objects,
      panels: ALL_PANELS,
      ribbonActions: ribbonActions(),
      onRibbonTab: vi.fn(),
      onSelectToolboxTab: vi.fn()
    });

    expect(entries.some((e) => e.id === 'object:obj_coin')).toBe(true);
    expect(entries.some((e) => e.id === 'insert:block')).toBe(true);
    expect(entries.some((e) => e.id === 'cmd:playtest')).toBe(true);
    expect(entries.some((e) => e.id === 'tool:map')).toBe(true);
    expect(entries.some((e) => e.id === 'mode:script')).toBe(true);
  });

  it('selects and focuses a scene object when executed', () => {
    const onSelectObject = vi.fn();
    const onFocusObject = vi.fn();
    const entries = buildPaletteEntries({
      objects,
      panels: ALL_PANELS,
      ribbonActions: ribbonActions(),
      onSelectObject,
      onFocusObject,
      onRibbonTab: vi.fn()
    });

    const matches = filterPaletteEntries(entries, 'GoldenCoin', 'object');
    expect(matches).toHaveLength(1);
    matches[0].onExecute();
    expect(onSelectObject).toHaveBeenCalledWith('obj_coin');
    expect(onFocusObject).toHaveBeenCalledWith('obj_coin');
  });

  it('inserts a matching part when executed in insert mode', () => {
    const onAddObject = vi.fn();
    const entries = buildPaletteEntries({
      objects,
      panels: ALL_PANELS,
      ribbonActions: ribbonActions({ onAddObject }),
      onRibbonTab: vi.fn()
    });

    const matches = filterPaletteEntries(entries, 'jump', 'insert');
    expect(matches.length).toBeGreaterThan(0);
    matches[0].onExecute();
    expect(onAddObject).toHaveBeenCalledWith('jump_pad');
  });
});

describe('StudioCommandPalette rendering', () => {
  it('renders dialog, search input and category pills when open', () => {
    const html = renderToString(
      <StudioCommandPalette
        open
        initialCategory="insert"
        onClose={vi.fn()}
        objects={[part({ id: 'a', name: 'HeroPart' })]}
        panels={ALL_PANELS}
        ribbonActions={ribbonActions()}
        onRibbonTab={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="studio-command-palette"');
    expect(html).toContain('Quick Insert: type part name');
    expect(html).toContain('data-testid="studio-palette-tab-insert"');
    expect(html).toContain('data-testid="studio-palette-item-insert:block"');
  });

  it('renders nothing when closed', () => {
    const html = renderToString(
      <StudioCommandPalette
        open={false}
        onClose={vi.fn()}
        objects={[]}
        panels={ALL_PANELS}
        ribbonActions={ribbonActions()}
        onRibbonTab={vi.fn()}
      />
    );
    expect(html).toBe('');
  });
});

describe('Explorer hierarchy-aware filtering', () => {
  const tree = [
    part({ id: 'root', name: 'Level1', type: 'folder' }),
    part({ id: 'sub', name: 'TrapRoom', type: 'model', parentId: 'root' }),
    part({ id: 'leaf', name: 'BossReward', type: 'coin', parentId: 'sub' }),
    part({ id: 'lamp', name: 'HallGlow', type: 'light' }),
    part({ id: 'scripted', name: 'DoorController', type: 'block', luaScript: 'print(1)' })
  ];

  it('keeps ancestor folders visible when a nested child matches by type', () => {
    const { visibleIds, matchCount } = computeExplorerVisibility(tree, 'coin', 'all');
    expect(matchCount).toBe(1);
    expect(visibleIds?.has('leaf')).toBe(true);
    expect(visibleIds?.has('sub')).toBe(true);
    expect(visibleIds?.has('root')).toBe(true);
    expect(visibleIds?.has('lamp')).toBe(false);
  });

  it('filters by quick chip categories (scripts, gameplay, lights)', () => {
    expect(computeExplorerVisibility(tree, '', 'scripts').matchCount).toBe(1);
    expect(computeExplorerVisibility(tree, '', 'gameplay').matchCount).toBe(1);
    expect(computeExplorerVisibility(tree, '', 'lights').matchCount).toBe(1);
  });
});

describe('Next-Gen Top Bar & Searchable Object Palette', () => {
  it('renders central search trigger, quick insert, save and prominent Play button', () => {
    const html = renderToString(
      <StudioMenuBar
        documentName="Obby"
        isDirty
        actions={menuActions({
          onOpenCommandPalette: vi.fn(),
          onOpenQuickInsert: vi.fn(),
          onPlaytest: vi.fn(),
          onSave: vi.fn()
        })}
      />
    );
    expect(html).toContain('data-testid="studio-global-search-trigger"');
    expect(html).toContain('data-testid="studio-quick-insert-trigger"');
    expect(html).toContain('data-testid="studio-topbar-play"');
    expect(html).toContain('Ctrl+K');
  });

  it('renders search input and category tabs in StudioObjectPalette', () => {
    const html = renderToString(<StudioObjectPalette onAddObject={vi.fn()} />);
    expect(html).toContain('data-testid="studio-palette-search"');
    ['all', 'geometry', 'gameplay', 'effects', 'interactive'].forEach((cat) => {
      expect(html).toContain(`data-testid="studio-palette-cat-${cat}"`);
    });
  });
});
