// Opaque-box E2E tests for F2 (R2): Studio camera rig, right-drag orbit/look,
// middle-drag pan, upward pitch, proportional zoom, 3D flycam, raycast & input guards.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { attachStudioPointer } from '../src/engine/studio/studioViewportInput';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import { selectionIdAt, type StudioEntry } from '../src/engine/studio/studioInteraction';
import { StudioViewport } from '../src/pages/studio/StudioViewport';
import { I18nProvider } from '../src/i18n/context';
import { createFakeEventTarget, createMockCanvas, makeStudioPart, withMockGlobals } from './e2e_r1_r4_helpers';

function pointerHandlers(orbit = vi.fn(), pan = vi.fn(), zoom = vi.fn()) {
  return {
    isGizmoBusy: () => false, onPrimaryDown: () => false, onDragMove: vi.fn(),
    onDragEnd: vi.fn(), orbit, pan, zoom
  };
}

describe('E2E F2 (R2): Studio Camera & Viewport Controls', () => {
  describe('Tier 1: Happy Path Requirements', () => {
    it('T1-F2-1: right-drag orbits camera with pointer capture instead of panning', () => {
      const canvas = createMockCanvas(800, 600);
      const fakeWindow = createFakeEventTarget();
      const orbit = vi.fn();
      const pan = vi.fn();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, pointerHandlers(orbit, pan));
        canvas.emit('pointerdown', { button: 2, pointerId: 7, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointermove', { button: 2, pointerId: 7, clientX: 240, clientY: 170 });
        fakeWindow.emit('pointerup', { button: 2, pointerId: 7, clientX: 240, clientY: 170 });
        detach();
      });
      expect(canvas.setPointerCapture).toHaveBeenCalledWith(7);
      expect(orbit).toHaveBeenCalledWith(40, -30);
      expect(pan).not.toHaveBeenCalled();
    });

    it('T1-F2-2: middle-drag pans camera without triggering orbit', () => {
      const canvas = createMockCanvas(800, 600);
      const fakeWindow = createFakeEventTarget();
      const orbit = vi.fn();
      const pan = vi.fn();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, pointerHandlers(orbit, pan));
        canvas.emit('pointerdown', { button: 1, pointerId: 3, clientX: 300, clientY: 300 });
        fakeWindow.emit('pointermove', { button: 1, pointerId: 3, clientX: 325, clientY: 315 });
        fakeWindow.emit('pointerup', { button: 1, pointerId: 3, clientX: 325, clientY: 315 });
        detach();
      });
      expect(pan).toHaveBeenCalledWith(25, 15);
      expect(orbit).not.toHaveBeenCalled();
    });

    it('T1-F2-3: StudioCameraRig and FollowCamera allow upward look above horizon (phi > PI/2)', () => {
      const rig = new StudioCameraRig(new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000));
      rig.orbit(0, -300);
      expect(rig.getState().phi).toBeGreaterThan(Math.PI / 2);

      const follow = new FollowCamera({ phi: 1.2 });
      follow.orbit(0, -300);
      expect(follow.getPitch()).toBeGreaterThan(Math.PI / 2);
    });

    it('T1-F2-4: proportional zoom, 3D pitched WASD flycam, and focus framing work cleanly', () => {
      const rigClose = new StudioCameraRig(new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000));
      rigClose.focus({ x: 0, y: 0, z: 0 }, 10);
      const beforeClose = rigClose.getState().radius;
      rigClose.zoom(120);
      const deltaClose = Math.abs(rigClose.getState().radius - beforeClose);

      const rigFar = new StudioCameraRig(new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000));
      rigFar.focus({ x: 0, y: 0, z: 0 }, 100);
      const beforeFar = rigFar.getState().radius;
      rigFar.zoom(120);
      expect(Math.abs(rigFar.getState().radius - beforeFar)).toBeGreaterThan(deltaClose * 2);

      rigClose.orbit(0, -250);
      const startY = rigClose.getState().target.y;
      rigClose.setKey('w', true);
      rigClose.advance(0.1);
      expect(rigClose.getState().target.y).toBeGreaterThan(startY + 0.05);
    });

    it('T1-F2-5: StudioViewport keeps builder canvas mounted across tab switch and playtest overlay', () => {
      const renderVp = (view: 'builder' | 'script', playing: boolean) =>
        renderToString(
          React.createElement(I18nProvider, {
            initialLocale: 'en',
            children: React.createElement(StudioViewport, {
              view,
              canvas: React.createElement('canvas', { 'data-testid': 'persistent-studio-canvas', className: 'cursor-crosshair' }),
              objects: [makeStudioPart('p1')],
              animation: { clips: [], replaceClips: vi.fn() } as never,
              script: {
                code: 'print(1)', onCodeChange: vi.fn(), logs: [], executionTimeMs: null,
                hasError: false, errorMessage: null, isTesting: false, clearLogs: vi.fn(), runTest: vi.fn()
              },
              publish: {
                title: 'T', slug: 't', versionNumber: '1.0.0', description: '', notice: null,
                error: null, isPublishing: false, progress: null, onTitleChange: vi.fn(),
                onSlugChange: vi.fn(), onVersionChange: vi.fn(), onDescriptionChange: vi.fn(), onSubmit: vi.fn()
              },
              play: playing ? { objects: [makeStudioPart('p1')], title: 'T', onStop: vi.fn(), onLog: vi.fn() } : undefined
            })
          })
        );
      expect(renderVp('script', false)).toContain('persistent-studio-canvas');
      const playHtml = renderVp('builder', true);
      expect(playHtml).toContain('persistent-studio-canvas');
      expect(playHtml).toContain('Stop playtest');
    });
  });

  describe('Tier 2: Boundaries, Guards & Edge Cases', () => {
    it('T2-F2-1: extreme vertical orbit clamps phi safely within [0.1, PI - 0.15] without gimbal lock', () => {
      const rig = new StudioCameraRig(new THREE.PerspectiveCamera());
      rig.orbit(0, 10000);
      expect(rig.getState().phi).toBeGreaterThanOrEqual(0.1);
      rig.orbit(0, -10000);
      expect(rig.getState().phi).toBeLessThanOrEqual(Math.PI - 0.15 + 1e-6);
      expect(rig.getState().phi).toBeGreaterThan(Math.PI / 2);

      const follow = new FollowCamera();
      follow.orbit(0, -10000);
      expect(follow.getPitch()).toBeLessThanOrEqual(Math.PI - 0.15 + 1e-6);
      expect(follow.getPitch()).toBeGreaterThan(Math.PI / 2);
    });

    it('T2-F2-2: extreme wheel zoom clamps radius within [2, 200] and prevents scroll default', () => {
      const rig = new StudioCameraRig(new THREE.PerspectiveCamera());
      rig.zoom(-99999);
      expect(rig.getState().radius).toBe(2);
      rig.zoom(99999);
      expect(rig.getState().radius).toBe(200);

      const canvas = createMockCanvas();
      const fakeWindow = createFakeEventTarget();
      const zoom = vi.fn();
      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, pointerHandlers(vi.fn(), vi.fn(), zoom));
        const preventDefault = vi.fn();
        canvas.emit('wheel', { deltaY: 240, preventDefault });
        expect(preventDefault).toHaveBeenCalledTimes(1);
        expect(zoom).toHaveBeenCalledWith(240);
        detach();
      });
    });

    it('T2-F2-3: flycam blocks keys when typing in SELECT/INPUT/contentEditable and clears on blur', () => {
      const canvas = createMockCanvas();
      const fakeWindow = createFakeEventTarget();
      const onKeyChange = vi.fn();
      const onKeyClear = vi.fn();
      const activeEl = { tagName: 'SELECT', isContentEditable: false };
      withMockGlobals({ window: fakeWindow, document: { activeElement: activeEl } }, () => {
        const detach = attachStudioPointer(canvas as unknown as HTMLCanvasElement, {
          ...pointerHandlers(), flyEnabled: () => true, onKeyChange, onKeyClear
        });
        fakeWindow.emit('keydown', { key: 'w' });
        expect(onKeyChange).not.toHaveBeenCalled();

        activeEl.tagName = 'DIV';
        activeEl.isContentEditable = true;
        fakeWindow.emit('keydown', { key: 'w' });
        expect(onKeyChange).not.toHaveBeenCalled();

        activeEl.isContentEditable = false;
        fakeWindow.emit('keydown', { key: 'w' });
        expect(onKeyChange).toHaveBeenCalledWith('w', true);
        fakeWindow.emit('blur', {});
        expect(onKeyClear).toHaveBeenCalledTimes(1);
        detach();
      });
    });

    it('T2-F2-4: clicking an already-selected part preserves multi-selection and floor platforms never direct-drag', () => {
      const canvas = createMockCanvas(400, 400);
      const fakeWindow = createFakeEventTarget();
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 12, 12);
      camera.lookAt(0, 1, 0);
      camera.updateMatrixWorld(true);

      const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
      boxMesh.position.set(0, 1, 0);
      boxMesh.userData = { id: 'p_sel' };
      boxMesh.updateMatrixWorld(true);
      const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(64, 1, 64), new THREE.MeshBasicMaterial());
      floorMesh.position.set(0, -0.5, 0);
      floorMesh.userData = { id: 'floor_custom' };
      floorMesh.updateMatrixWorld(true);

      const onSelectSingle = vi.fn();
      const onDirectDrag = vi.fn();
      const entries = new Map<string, StudioEntry>([
        ['p_sel', { data: makeStudioPart('p_sel', 'block'), mesh: boxMesh }],
        ['floor_custom', { data: makeStudioPart('floor_custom', 'platform', { position: { x: 0, y: -0.5, z: 0 }, scale: { x: 64, y: 1, z: 64 } }), mesh: floorMesh }]
      ]);

      withMockGlobals({ window: fakeWindow }, () => {
        const detach = attachStudioScenePointer({
          canvas: canvas as unknown as HTMLCanvasElement, getScene: () => new THREE.Scene(),
          getCamera: () => camera, getEntries: () => entries, getBrush: () => null,
          getSelectedIds: () => ['p_sel', 'p_other'], onDirectDrag, isGizmoBusy: () => false,
          onDragEnd: vi.fn(), getCameraRig: () => null, isFlyMode: () => false,
          onSelectSingle, onToggleSelect: vi.fn(), onClearSelect: vi.fn(), onTerrainUpdate: vi.fn()
        } as unknown as Parameters<typeof attachStudioScenePointer>[0]);

        canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointerup', { button: 0, clientX: 200, clientY: 200 });
        expect(onSelectSingle).not.toHaveBeenCalled();

        entries.delete('p_sel');
        canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 200 });
        fakeWindow.emit('pointermove', { button: 0, clientX: 260, clientY: 200 });
        fakeWindow.emit('pointerup', { button: 0, clientX: 260, clientY: 200 });
        expect(onDirectDrag).not.toHaveBeenCalled();
        detach();
      });
    });

    it('T2-F2-5: selectionIdAt skips locked and canQuery=false parts in front of unlocked targets', () => {
      const canvas = createMockCanvas(400, 400);
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 0, 10);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);

      const front = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
      front.position.set(0, 0, 2);
      front.userData = { id: 'locked_part' };
      front.updateMatrixWorld(true);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
      back.userData = { id: 'open_part' };
      back.updateMatrixWorld(true);

      const entries = new Map<string, StudioEntry>([
        ['locked_part', { data: makeStudioPart('locked_part', 'block', { locked: true, canQuery: false }), mesh: front }],
        ['open_part', { data: makeStudioPart('open_part', 'block'), mesh: back }]
      ]);
      expect(selectionIdAt(camera, entries, canvas as unknown as HTMLCanvasElement, 200, 200)).toBe('open_part');
    });
  });
});
