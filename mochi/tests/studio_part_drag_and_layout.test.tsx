// Regression tests proving Studio direct XZ part dragging works without
// orbiting the camera, gizmo drags never rebuild the scene, and dock
// maximize/restore controls + layout defaults render cleanly.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StudioDockContainer } from '../src/components/studio/layout/StudioDockContainer';
import { StudioTabBar } from '../src/components/studio/layout/StudioTabBar';
import { createDefaultLayout, STORAGE_KEY_LAYOUT } from '../src/components/studio/layout/layoutDefaults';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import type { StudioObject } from '../src/engine/studio/types';

function makePart(id: string, x = 0, y = 1, z = 0): StudioObject {
  return {
    id,
    name: id,
    type: 'block',
    position: { x, y, z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 2, y: 2, z: 2 },
    color: '#3b82f6'
  };
}

function createFakeEventTarget() {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  return {
    addEventListener(type: string, fn: (event: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (event: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string, event: Record<string, unknown>) {
      listeners.get(type)?.forEach((fn) => fn(event));
    }
  };
}

describe('Studio part drag & dock layout regression suite', () => {
  it('separates rebuildRevision from commit() so live gizmo drags never call replaceAll()', () => {
    const historySrc = readFileSync(
      resolve(__dirname, '../src/components/studio/useStudioPatchHistory.ts'),
      'utf8'
    );
    const docSrc = readFileSync(
      resolve(__dirname, '../src/components/studio/useStudioDocument.ts'),
      'utf8'
    );
    expect(historySrc).toContain('publish(next, false)');
    expect(historySrc).toContain('if (bulkRebuild) setRebuildRevision');
    expect(docSrc).toContain('[rebuildRevision, sceneEngine]');
  });

  it('supports direct horizontal XZ dragging on a part without orbiting camera', () => {
    const fakeCanvas = Object.assign(createFakeEventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 400 })
    });
    const fakeWindow = createFakeEventTarget();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = fakeWindow;

    try {
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 12, 12);
      camera.lookAt(0, 1, 0);
      camera.updateMatrixWorld(true);

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
      mesh.position.set(0, 1, 0);
      mesh.userData = { id: 'part_drag' };
      mesh.updateMatrixWorld(true);

      const entries = new Map([['part_drag', { data: makePart('part_drag', 0, 1, 0), mesh }]]);
      const onDirectDrag = vi.fn();
      const orbit = vi.fn();

      const detach = attachStudioScenePointer({
        canvas: fakeCanvas as unknown as HTMLCanvasElement,
        getScene: () => new THREE.Scene(),
        getCamera: () => camera,
        getEntries: () => entries,
        getBrush: () => null,
        getGizmoMode: () => 'translate',
        getSnapStep: () => 1,
        onDirectDrag,
        isGizmoBusy: () => false,
        onDragEnd: () => {},
        getCameraRig: () => ({ orbit, pan: vi.fn(), zoom: vi.fn(), setKey: vi.fn(), clearKeys: vi.fn() } as never),
        isFlyMode: () => false,
        onSelectSingle: vi.fn(),
        onToggleSelect: vi.fn(),
        onClearSelect: vi.fn(),
        onTerrainUpdate: vi.fn()
      });

      fakeCanvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 200 });
      fakeWindow.emit('pointermove', { button: 0, clientX: 260, clientY: 200 });
      fakeWindow.emit('pointerup', { button: 0, clientX: 260, clientY: 200 });
      detach();

      expect(onDirectDrag).toHaveBeenCalled();
      const [dragId, nextPos] = onDirectDrag.mock.calls[onDirectDrag.mock.calls.length - 1];
      expect(dragId).toBe('part_drag');
      expect(nextPos.x).toBeGreaterThan(0);
      expect(nextPos.y).toBe(1);
      expect(orbit).not.toHaveBeenCalled();
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('uses v2 layout storage key and renders maximize controls on dock panes', () => {
    expect(STORAGE_KEY_LAYOUT).toBe('mochi_studio_layout_v2');

    const slots = {
      viewport: <div>3D</div>,
      toolbox: <div>Tools</div>,
      explorer: <div>Tree</div>,
      properties: <div>Props</div>,
      output: <div>Log</div>
    };
    const html = renderToStaticMarkup(
      <StudioDockContainer slots={slots} initialLayout={createDefaultLayout()} />
    );
    expect(html).toContain('Maximize pane');
    // Dock pane body MUST be a flex-col full-height host so absolute WebGL viewports never collapse to 0px.
    expect(html).toContain('flex-1 flex flex-col min-h-0 min-w-0 w-full h-full overflow-hidden relative');

    const viewportSrc = readFileSync(
      resolve(__dirname, '../src/pages/studio/StudioViewport.tsx'),
      'utf8'
    );
    expect(viewportSrc).toContain('flex-1 flex min-h-0 min-w-0 w-full h-full');

    const toggleMax = vi.fn();
    const restoredHtml = renderToStaticMarkup(
      <StudioTabBar
        paneId="pane_viewport"
        tabs={['viewport']}
        activeTabId="viewport"
        isMaximized
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleMaximize={toggleMax}
        onStartDragTab={vi.fn()}
      />
    );
    expect(restoredHtml).toContain('Restore pane');
  });
});
