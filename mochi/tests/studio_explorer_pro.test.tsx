// Explorer Pro UX: Studio-exclusive context menu guards, searchable Insert Object picker,
// bespoke script/network/UI icons, cross-service hierarchy filters, and Script class parity.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioExplorerPanel } from '../src/components/studio/shell/StudioExplorerPanel';
import { StudioInsertObjectPicker } from '../src/components/studio/shell/StudioInsertObjectPicker';
import { StudioExplorerBgMenu } from '../src/components/studio/shell/StudioExplorerBgMenu';
import { StudioExplorerContextMenu } from '../src/components/studio/shell/StudioExplorerContextMenu';
import { StudioExplorerServiceMenu } from '../src/components/studio/shell/StudioExplorerServiceMenu';
import { objectTypeIcon } from '../src/components/studio/shell/objectIcons';
import { INSERT_CATEGORIES, INSERT_OBJECT_CATALOG, getRecommendedTypes } from '../src/components/studio/shell/insertObjectCatalog';
import { matchesExplorerObject } from '../src/components/studio/shell/explorerFilter';
import { createStudioObjectInstance } from '../src/components/studio/studioObjectFactory';
import { isA } from '../src/engine/runtime/nodeClasses';
import { resolveLuaClass } from '../src/engine/runtime/nodeFactory';
import { part, plain } from './shellFixtures';

describe('Explorer Pro UX and Searchable Insert Picker', () => {
  it('renders distinct duotone Studio icons for scripts, remotes, prompts, and UIs', () => {
    const cubeSvg = renderToString(objectTypeIcon('block') as React.ReactElement);
    const specialTypes = [
      'script', 'local_script', 'module_script', 'remote_event', 'remote_function',
      'bindable_event', 'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight'
    ] as const;

    const rendered = new Set<string>();
    for (const type of specialTypes) {
      const svg = renderToString(objectTypeIcon(type) as React.ReactElement);
      expect(svg).toContain('<svg');
      expect(svg).not.toBe(cubeSvg);
      rendered.add(svg);
    }
    expect(rendered.size).toBe(specialTypes.length);
  });

  it('covers all object classes cleanly across Insert Object categories and service recommendations', () => {
    expect(INSERT_CATEGORIES.length).toBeGreaterThanOrEqual(7);
    expect(INSERT_OBJECT_CATALOG.length).toBeGreaterThanOrEqual(30);
    expect(getRecommendedTypes('serverscriptservice')[0]).toBe('script');
    expect(getRecommendedTypes('replicatedstorage')).toContain('remote_event');
    expect(getRecommendedTypes('starterpack')).toContain('tool');
    expect(getRecommendedTypes('startergui')).toContain('billboard_gui');
  });

  it('renders searchable Insert Object picker with search box, categories, and top picks', () => {
    const html = renderToString(
      <StudioInsertObjectPicker
        targetLabel="ServerScriptService"
        serviceId="serverscriptservice"
        x={400}
        y={120}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    const txt = plain(html);
    expect(html).toContain('data-testid="insert-object-picker"');
    expect(html).toContain('data-testid="insert-object-search"');
    expect(txt).toContain('Insert into ServerScriptService');
    expect(txt).toContain('Recommended for ServerScriptService');
    expect(txt).toContain('Scripts &amp; Net');
    expect(html).toContain('data-testid="insert-option-script"');
  });

  it('renders Studio Explorer background, service, and object context menus with full actions', () => {
    const bgHtml = renderToString(
      <StudioExplorerBgMenu
        x={50} y={50} canPaste
        onClose={vi.fn()} onOpenInsertPicker={vi.fn()} onInsertQuick={vi.fn()}
        onPasteIntoWorkspace={vi.fn()} onExpandAll={vi.fn()} onCollapseAll={vi.fn()} onSelectAll={vi.fn()}
      />
    );
    expect(bgHtml).toContain('Insert Object...');
    expect(bgHtml).toContain('Expand All Services');
    expect(bgHtml).toContain('Collapse All Services');

    const svcHtml = renderToString(
      <StudioExplorerServiceMenu
        serviceId="soundservice" x={50} y={50} isCollapsed={false} childCount={1}
        onClose={vi.fn()} onToggleCollapse={vi.fn()} onOpenInsertPicker={vi.fn()}
        onInsertObject={vi.fn()} onOpenServiceSettings={vi.fn()}
      />
    );
    expect(svcHtml).toContain('Insert Sound 3D');

    const objHtml = renderToString(
      <StudioExplorerContextMenu
        object={part({ name: 'LockedWall', locked: true })} x={10} y={10}
        onClose={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onFocus={vi.fn()}
        onOpenScript={vi.fn()} onToggleLock={vi.fn()} onToggleAnchor={vi.fn()} onPasteInto={vi.fn()} canPaste
      />
    );
    expect(objHtml).toContain('Open in Script Editor');
    expect(objHtml).toContain('Paste Into');
    expect(objHtml).toContain('Unlock');
  });

  it('exposes Insert triggers, Expand/Collapse controls, and quick category filters on ExplorerPanel', () => {
    const html = renderToString(
      <StudioExplorerPanel
        objects={[part({ id: 'p1', name: 'Wall', serviceId: 'workspace' })]}
        selectedId="p1"
        selectedIds={['p1']}
        selectedService={null}
        onSelectObject={vi.fn()}
        onSelectService={vi.fn()}
        onAddObject={vi.fn()}
        onOpenInScriptEditor={vi.fn()}
      />
    );
    expect(html).toContain('data-testid="explorer-open-insert-btn"');
    expect(html).toContain('data-testid="explorer-service-insert-workspace"');
    expect(html).toContain('data-testid="explorer-row-insert-p1"');
    expect(html).toContain('data-testid="explorer-filter-parts"');
    expect(html).toContain('data-testid="explorer-filter-ui"');
    expect(html).toContain('Expand all services');
  });

  it('registers Script and LocalScript classes cleanly across runtime and object factory', () => {
    expect(resolveLuaClass('Script')).toBe('script');
    expect(resolveLuaClass('LocalScript')).toBe('local_script');
    expect(isA('script', 'Script')).toBe(true);
    expect(isA('script', 'LuaSourceContainer')).toBe(true);
    expect(isA('local_script', 'LocalScript')).toBe(true);

    const sObj = createStudioObjectInstance('script', 's_1', 3, { serviceId: 'serverscriptservice' });
    expect(sObj.name).toBe('Script_3');
    expect(sObj.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(matchesExplorerObject(sObj, '', 'scripts')).toBe(true);
    expect(matchesExplorerObject(part({ type: 'remote_event', name: 'HitEvent' }), 'hit', 'ui')).toBe(true);
  });
});
