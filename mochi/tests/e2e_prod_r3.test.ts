// Opaque-box E2E tests (Tiers 1-2) for R3:
// Studio Context Menu, Native Suppression, Pro Explorer & Shortcuts.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { StudioEditorShell } from '../src/components/studio/shell/StudioEditorShell';
import { StudioExplorerContextMenu } from '../src/components/studio/shell/StudioExplorerContextMenu';
import { isDescendant, StudioExplorerPanel } from '../src/components/studio/shell/StudioExplorerPanel';
import { computeExplorerVisibility, matchesExplorerObject } from '../src/components/studio/shell/explorerFilter';
import { collectClipboard, hasDanglingReferences, offsetClipboard, remapClipboard } from '../src/engine/studio/studioClipboard';
import { attachStudioPointer } from '../src/engine/studio/studioViewportInput';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import { selectionIdAt } from '../src/engine/studio/studioInteraction';
import { ALL_PANELS, menuActions } from './shellFixtures';
import {
  createFakeEventTarget, createMockCanvas, makeBoxEntry, makeCamera,
  makeProdPart, makeRayEntries, makeStatusBarProps, plain, renderPlain,
  ribbonActions, withMockGlobals
} from './e2e_prod_helpers';

describe('E2E Production R3: Context Menu, Pro Explorer & Shortcuts', () => {
  describe('Tier 1: R3 Core Happy Path', () => {
    it('T1-R3-1: Studio viewport pointer suppresses native contextmenu, shell renders root, and ExplorerContextMenu renders role="menuitem"', () => {
      const canvas = createMockCanvas(400, 400);
      const fakeWindow = createFakeEventTarget();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, {
          isGizmoBusy: () => false, onPrimaryDown: () => false, onDragMove: vi.fn(), onDragEnd: vi.fn(),
          orbit: vi.fn(), pan: vi.fn(), zoom: vi.fn()
        });
        const ctxEvt = { preventDefault: vi.fn() };
        canvas.emit('contextmenu', ctxEvt);
        expect(ctxEvt.preventDefault).toHaveBeenCalledTimes(1);
        detach();
        const postDetachEvt = { preventDefault: vi.fn() };
        canvas.emit('contextmenu', postDetachEvt);
        expect(postDetachEvt.preventDefault).not.toHaveBeenCalled();
      });
      const shellHtml = renderPlain(React.createElement(StudioEditorShell, {
        documentName: 'ProdWorld', isDirty: false, panels: ALL_PANELS, ribbonTab: 'home',
        onRibbonTab: vi.fn(), ribbonActions: ribbonActions(), menuActions: menuActions(),
        viewport: React.createElement('div', null, 'Viewport'),
        status: makeStatusBarProps({ partCount: 1, selectionLabel: 'None', isDirty: false })
      }));
      expect(shellHtml).toContain('studio-shell-root');
      const menuHtml = plain(renderToString(React.createElement(StudioExplorerContextMenu, {
        object: makeProdPart('b1'), x: 40, y: 40, onClose: vi.fn(), onRename: vi.fn(),
        onCut: vi.fn(), onCopy: vi.fn(), onPasteInto: vi.fn(), canPaste: true,
        onDuplicate: vi.fn(), onDelete: vi.fn(), onFocus: vi.fn(), onGroup: vi.fn()
      })));
      expect(menuHtml).toContain('role="menu"');
      expect(menuHtml).toContain('role="menuitem"');
      for (const lbl of ['Rename', 'Cut', 'Copy', 'Duplicate', 'Focus', 'Group into model', 'Delete']) {
        expect(menuHtml).toContain(lbl);
      }
    });

    it('T1-R3-2: Viewport pointer uses 4px drag threshold for LMB direct drag and RMB onContextMenu', () => {
      const canvas = createMockCanvas(400, 400);
      const fakeWindow = createFakeEventTarget();
      const camera = makeCamera([0, 1, 10], [0, 1, 0]);
      const entries = makeBoxEntry('p_ctx');
      const onDirectDrag = vi.fn();
      const onContextMenu = vi.fn();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioScenePointer({
          canvas: canvas as unknown as HTMLCanvasElement, getScene: () => new THREE.Scene(),
          getCamera: () => camera, getEntries: () => entries, getBrush: () => null,
          onDirectDrag, isGizmoBusy: () => false, onDragEnd: vi.fn(), getCameraRig: () => null,
          isFlyMode: () => false, onSelectSingle: vi.fn(), onToggleSelect: vi.fn(),
          onClearSelect: vi.fn(), onTerrainUpdate: vi.fn(), onContextMenu
        });
        canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointermove', { button: 0, clientX: 202, clientY: 201 });
        expect(onDirectDrag).not.toHaveBeenCalled();
        fakeWindow.emit('pointermove', { button: 0, clientX: 212, clientY: 225 });
        fakeWindow.emit('pointerup', { button: 0, clientX: 212, clientY: 225 });
        expect(onDirectDrag).toHaveBeenCalled();
        canvas.emit('pointerdown', { button: 2, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointerup', { button: 2, clientX: 201, clientY: 200 });
        expect(onContextMenu).toHaveBeenCalledWith('p_ctx', 201, 200);
        onContextMenu.mockClear();
        canvas.emit('pointerdown', { button: 2, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointermove', { button: 2, clientX: 210, clientY: 200 });
        fakeWindow.emit('pointerup', { button: 2, clientX: 210, clientY: 200 });
        expect(onContextMenu).not.toHaveBeenCalled();
        detach();
      });
    });

    it('T1-R3-3: StudioExplorerPanel renders categorized services, SVG icons, and search bar', () => {
      const html = plain(renderToString(React.createElement(StudioExplorerPanel, {
        objects: [makeProdPart('p1'), makeProdPart('s1', 'script', { serviceId: 'serverscriptservice' })],
        selectedId: 'p1', selectedIds: ['p1'], selectedService: null, onSelectObject: vi.fn(), onSelectService: vi.fn()
      })));
      for (const svc of ['Workspace', 'Players', 'Lighting', 'ReplicatedStorage', 'ServerScriptService', 'StarterGui', 'StarterPack', 'SoundService']) {
        expect(html).toContain(svc);
      }
      expect(html).toContain('<svg');
      expect(html).toContain('role="tree"');
    });

    it('T1-R3-4: Explorer filters by name, quick-filter category, and service name while preserving ancestors', () => {
      const folder = makeProdPart('f1', 'folder', { name: 'LogicFolder', serviceId: 'serverscriptservice' });
      const srvScript = makeProdPart('s1', 'script', { name: 'RoundLoop', parentId: 'f1', serviceId: 'serverscriptservice' });
      const block = makeProdPart('b1', 'block', { name: 'FloorPart', serviceId: 'workspace' });
      const byCat = computeExplorerVisibility([folder, srvScript, block], '', 'scripts');
      expect(byCat.matchCount).toBe(1);
      expect([byCat.visibleIds?.has('f1'), byCat.visibleIds?.has('s1'), byCat.visibleIds?.has('b1')]).toEqual([true, true, false]);
      expect(matchesExplorerObject(srvScript, 'ServerScriptService', 'all')).toBe(true);
    });

    it('T1-R3-5: Clipboard Copy/Paste/Offset remaps parent graph cleanly preserving serviceId', () => {
      const model = makeProdPart('m1', 'model', { serviceId: 'workspace' });
      const child = makeProdPart('c1', 'block', { parentId: 'm1', serviceId: 'workspace' });
      const copied = collectClipboard([model, child], ['m1']);
      expect(copied).toHaveLength(2);
      let seq = 0;
      const remapped = offsetClipboard(remapClipboard(copied, (t) => `${t}_copy_${++seq}`), 1);
      expect(remapped[0].id).not.toBe('m1');
      expect([remapped[1].parentId, remapped[0].serviceId, hasDanglingReferences(remapped, remapped)]).toEqual([remapped[0].id, 'workspace', false]);
    });
  });

  describe('Tier 2: R3 Boundaries, Guards & Edge Cases', () => {
    it('T2-R3-1: isDescendant prevents circular reparenting into descendants', () => {
      const tree = [makeProdPart('a', 'model'), makeProdPart('b', 'folder', { parentId: 'a' }), makeProdPart('c', 'block', { parentId: 'b' })];
      expect([isDescendant(tree, 'c', 'a'), isDescendant(tree, 'a', 'c')]).toEqual([true, false]);
    });

    it('T2-R3-2: computeExplorerVisibility handles whitespace and zero-match queries cleanly', () => {
      const objs = [makeProdPart('p1', 'block', { name: 'Crate' })];
      expect(computeExplorerVisibility(objs, '   ', 'all')).toEqual({ visibleIds: null, matchCount: 1 });
      const none = computeExplorerVisibility(objs, 'NoSuchItemXYZ', 'all');
      expect([none.matchCount, none.visibleIds?.size]).toEqual([0, 0]);
    });

    it('T2-R3-3: StudioExplorerContextMenu disables Paste Into when canPaste=false and swaps Group/Ungroup on models', () => {
      const partHtml = renderToString(React.createElement(StudioExplorerContextMenu, {
        object: makeProdPart('p1', 'block'), x: 0, y: 0, onClose: vi.fn(), onRename: vi.fn(),
        onPasteInto: vi.fn(), canPaste: false, onDuplicate: vi.fn(), onDelete: vi.fn(), onFocus: vi.fn(), onGroup: vi.fn(), onUngroup: vi.fn()
      }));
      expect(partHtml).toContain('disabled=""');
      expect(partHtml).toContain('Group into model');
      const modelHtml = renderToString(React.createElement(StudioExplorerContextMenu, {
        object: makeProdPart('m1', 'model'), x: 0, y: 0, onClose: vi.fn(), onRename: vi.fn(),
        onDuplicate: vi.fn(), onDelete: vi.fn(), onFocus: vi.fn(), onGroup: vi.fn(), onUngroup: vi.fn()
      }));
      expect(modelHtml).toContain('Ungroup');
      expect(modelHtml).not.toContain('Group into model');
    });

    it('T2-R3-4: attachStudioPointer ignores fly/nav keys when typing in INPUT, TEXTAREA, SELECT, or contentEditable', () => {
      const canvas = createMockCanvas();
      const fakeWindow = createFakeEventTarget();
      const onKeyChange = vi.fn();
      const active = { tagName: 'INPUT', isContentEditable: false };
      withMockGlobals({ window: fakeWindow, document: { activeElement: active } }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, {
          isGizmoBusy: () => false, onPrimaryDown: () => false, onDragMove: vi.fn(), onDragEnd: vi.fn(),
          orbit: vi.fn(), pan: vi.fn(), zoom: vi.fn(), flyEnabled: () => true, onKeyChange
        });
        for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
          active.tagName = tag;
          fakeWindow.emit('keydown', { key: 'w' });
        }
        active.tagName = 'DIV';
        active.isContentEditable = true;
        fakeWindow.emit('keydown', { key: 'w' });
        expect(onKeyChange).not.toHaveBeenCalled();
        detach();
      });
    });

    it('T2-R3-5: selectionIdAt skips locked/canQuery=false objects and multi-selection stays intact on click', () => {
      expect(selectionIdAt(makeCamera([0, 0, 10], [0, 0, 0]), makeRayEntries(), createMockCanvas(400, 400) as unknown as HTMLCanvasElement, 200, 200)).toBe('open_id');
      const canvas = createMockCanvas(400, 400);
      const fakeWindow = createFakeEventTarget();
      const camera = makeCamera([0, 1, 10], [0, 1, 0]);
      const entries = makeBoxEntry('p1');
      const onSelectSingle = vi.fn();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioScenePointer({
          canvas: canvas as unknown as HTMLCanvasElement, getScene: () => new THREE.Scene(),
          getCamera: () => camera, getEntries: () => entries, getSelectedIds: () => ['p1', 'p2'],
          getBrush: () => null, isGizmoBusy: () => false, onDragEnd: vi.fn(), getCameraRig: () => null,
          isFlyMode: () => false, onSelectSingle, onToggleSelect: vi.fn(), onClearSelect: vi.fn(),
          onTerrainUpdate: vi.fn(), onDirectDrag: vi.fn()
        });
        canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointerup', { button: 0, clientX: 200, clientY: 200 });
        expect(onSelectSingle).not.toHaveBeenCalled();
        detach();
      });
    });
  });
});
