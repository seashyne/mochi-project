// M3 unit & UI contract tests: 3D Viewport custom context menu, Editable text context menu,
// Explorer multi-select context badges, empty service search, grouping metadata, and line/token compliance.

import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StudioViewportContextMenu } from '../src/components/studio/shell/StudioViewportContextMenu';
import { StudioEditableContextMenu } from '../src/components/studio/shell/StudioEditableContextMenu';
import { StudioExplorerBgMenu } from '../src/components/studio/shell/StudioExplorerBgMenu';
import { StudioExplorerContextMenu } from '../src/components/studio/shell/StudioExplorerContextMenu';
import { buildGroupedModel } from '../src/components/studio/studioDocumentHelpers';
import { makeProdPart, plain } from './e2e_prod_helpers';

const M3_FILES = [
  'src/apps/studio/StudioApp.tsx',
  'src/components/studio/shell/StudioEditorShell.tsx',
  'src/components/studio/shell/StudioViewportContextMenu.tsx',
  'src/components/studio/shell/StudioEditableContextMenu.tsx',
  'src/components/studio/shell/StudioExplorerPanel.tsx',
  'src/components/studio/shell/StudioExplorerOverlays.tsx',
  'src/components/studio/shell/StudioExplorerContextMenu.tsx',
  'src/components/studio/shell/StudioExplorerBgMenu.tsx',
  'src/components/studio/shell/StudioShell.tsx',
  'src/components/studio/shell/useMenuNavigation.ts',
  'src/components/studio/useStudioDocument.ts',
  'src/components/studio/studioDocumentHelpers.ts',
  'src/pages/studio/useStudioViewportMenu.tsx',
  'src/pages/StudioPage.tsx'
];

describe('M3 Context Menu, Pro Explorer & Document Grouping', () => {
  it('StudioViewportContextMenu renders hit-object actions with multi-select count and empty-canvas actions', () => {
    const partHtml = plain(
      renderToString(
        <StudioViewportContextMenu
          hitObject={makeProdPart('p1', 'block', { name: 'TowerBlock', anchored: false, canCollide: false, visible: false })}
          selectedCount={3}
          x={120}
          y={140}
          canPaste
          gridVisible
          onClose={vi.fn()}
          onFocus={vi.fn()}
          onCut={vi.fn()}
          onCopy={vi.fn()}
          onPaste={vi.fn()}
          onDuplicate={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onToggleAnchor={vi.fn()}
          onToggleCanCollide={vi.fn()}
          onToggleVisible={vi.fn()}
          onToggleLock={vi.fn()}
          onOpenScript={vi.fn()}
          onDelete={vi.fn()}
          onInsertPart={vi.fn()}
          onSelectAll={vi.fn()}
          onToggleGrid={vi.fn()}
        />
      )
    );
    expect(partHtml).toContain('role="menu"');
    expect(partHtml).toContain('role="menuitem"');
    expect(partHtml).toContain('TowerBlock (+2)');
    expect(partHtml).toContain('Duplicate (3)');
    expect(partHtml).toContain('Delete (3)');
    expect(partHtml).toContain('Enable Collisions');
    expect(partHtml).toContain('Show Part');
    expect(partHtml).toContain('Group into model');

    const emptyHtml = plain(
      renderToString(
        <StudioViewportContextMenu
          hitObject={null}
          selectedCount={0}
          x={200}
          y={200}
          canPaste={false}
          gridVisible
          onClose={vi.fn()}
          onFocus={vi.fn()}
          onCut={vi.fn()}
          onCopy={vi.fn()}
          onPaste={vi.fn()}
          onDuplicate={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onToggleAnchor={vi.fn()}
          onToggleCanCollide={vi.fn()}
          onToggleVisible={vi.fn()}
          onToggleLock={vi.fn()}
          onDelete={vi.fn()}
          onInsertPart={vi.fn()}
          onSelectAll={vi.fn()}
          onToggleGrid={vi.fn()}
        />
      )
    );
    expect(emptyHtml).toContain('3D Viewport');
    expect(emptyHtml).toContain('Insert Part');
    expect(emptyHtml).toContain('Focus All');
    expect(emptyHtml).toContain('Hide Workspace Grid');
    expect(emptyHtml).toContain('disabled=""');
  });

  it('StudioEditableContextMenu and StudioExplorerBgMenu expose role="menuitem" across all actions', () => {
    const editHtml = plain(
      renderToString(
        <StudioEditableContextMenu x={50} y={50} target={{} as HTMLElement} onClose={vi.fn()} />
      )
    );
    expect(editHtml).toContain('role="menu"');
    expect(editHtml).toContain('role="menuitem"');
    for (const label of ['Cut', 'Copy', 'Paste', 'Select All']) {
      expect(editHtml).toContain(label);
    }

    const bgHtml = plain(
      renderToString(
        <StudioExplorerBgMenu
          x={30}
          y={30}
          canPaste
          onClose={vi.fn()}
          onOpenInsertPicker={vi.fn()}
          onInsertQuick={vi.fn()}
          onPasteIntoWorkspace={vi.fn()}
          onExpandAll={vi.fn()}
          onCollapseAll={vi.fn()}
          onSelectAll={vi.fn()}
        />
      )
    );
    const buttonCount = (bgHtml.match(/<button /g) ?? []).length;
    const menuItemCount = (bgHtml.match(/role="menuitem"/g) ?? []).length;
    expect(buttonCount).toBeGreaterThan(0);
    expect(menuItemCount).toBe(buttonCount);
  });

  it('StudioExplorerContextMenu shows multi-select batch count and buildGroupedModel preserves serviceId/parentId', () => {
    const html = plain(
      renderToString(
        <StudioExplorerContextMenu
          object={makeProdPart('p1', 'block', { name: 'Brick' })}
          selectedCount={4}
          x={10}
          y={10}
          onClose={vi.fn()}
          onRename={vi.fn()}
          onCut={vi.fn()}
          onCopy={vi.fn()}
          onDuplicate={vi.fn()}
          onDelete={vi.fn()}
          onFocus={vi.fn()}
        />
      )
    );
    expect(html).toContain('Brick (+3)');
    expect(html).toContain('Cut (4)');
    expect(html).toContain('Copy (4)');
    expect(html).toContain('Duplicate (4)');
    expect(html).toContain('Delete (4)');

    const m1 = makeProdPart('a', 'block', {
      parentId: 'folder_1',
      serviceId: 'replicatedstorage',
      position: { x: 2, y: 4, z: 6 }
    });
    const m2 = makeProdPart('b', 'block', {
      parentId: 'folder_1',
      serviceId: 'replicatedstorage',
      position: { x: 6, y: 8, z: 10 }
    });
    const model = buildGroupedModel([m1, m2], [m1, m2], 'model_1');
    expect(model.serviceId).toBe('replicatedstorage');
    expect(model.parentId).toBe('folder_1');
    expect(model.position).toEqual({ x: 4, y: 6, z: 8 });
  });

  it('all M3 files obey line ceilings, Studio token rules, and zero Unicode emojis', () => {
    const forbiddenTokens =
      /(\b(bg|text|border|accent)-(emerald|amber|rose|violet|indigo|sky|red|green|purple|pink|orange|slate|gray|zinc|neutral)-[0-9]{3})|mochi-input|mochi-btn-primary|shadow-mochi-cyan/;
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const rel of M3_FILES) {
      const content = readFileSync(join(__dirname, '..', rel), 'utf-8');
      const lineCount = content.split('\n').length;
      if (rel === 'src/pages/StudioPage.tsx') {
        expect(lineCount, `${rel} exceeded 275 lines`).toBeLessThanOrEqual(275);
      } else {
        expect(lineCount, `${rel} exceeded 300 lines`).toBeLessThanOrEqual(300);
      }
      expect(content, `${rel} has forbidden CSS class`).not.toMatch(forbiddenTokens);
      expect(content, `${rel} contains Unicode emoji`).not.toMatch(emojiRegex);
    }
  });
});
