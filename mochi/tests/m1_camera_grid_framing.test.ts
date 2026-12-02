// Milestone M1 dedicated tests for Feature #1 (camera framing, dollyZoom reversibility,
// < 4px Baseplate/sky selection guard, RMB context menu hooks) and Feature #2 (StudioGroundGrid,
// StudioScene grid toggle, and RibbonGridToggle).

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    info = { render: { calls: 12, triangles: 600, lines: 0, points: 0 }, memory: { textures: 1, geometries: 1 } };
    shadowMap = { enabled: true, type: actual.PCFSoftShadowMap };
    toneMapping = actual.NoToneMapping;
    toneMappingExposure = 1;
    constructor({ canvas }: { canvas?: HTMLCanvasElement } = {}) {
      this.domElement = canvas || ({ width: 800, height: 600, clientWidth: 800, clientHeight: 600 } as HTMLCanvasElement);
    }
    setSize = vi.fn();
    setPixelRatio = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...actual, WebGLRenderer: MockWebGLRenderer };
});

import { StudioScene } from '../src/engine/studio/studioScene';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { collectFramingMeshes, frameSelectionOrWorkspace } from '../src/engine/studio/sceneFraming';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import { createStudioGroundGrid, updateStudioGroundGrid } from '../src/engine/studio/studioGroundGrid';
import { HomeGroups } from '../src/components/studio/shell/ribbonGroups';
import { useStudioPreferences } from '../src/store/useStudioPreferences';
import type { StudioObject } from '../src/engine/studio/types';
import { createFakeEventTarget, createMockCanvas, makeStudioPart, withMockGlobals } from './e2e_r1_r4_helpers';
import { ribbonActions } from './shellFixtures';

describe('M1 Feature #1 & #2: Camera, Framing, Context Hook & Grid', () => {
  afterEach(() => {
    useStudioPreferences.setState({ showGrid: false });
  });

  it('frames model, folder, nested models, and falls back to visible workspace geometry when empty', () => {
    const cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000);
    const rig = new StudioCameraRig(cam);

    const p1Mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    p1Mesh.position.set(20, 4, -10);
    p1Mesh.updateMatrixWorld(true);
    const p2Mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    p2Mesh.position.set(24, 4, -10);
    p2Mesh.updateMatrixWorld(true);

    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['folder_1', { data: makeStudioPart('folder_1', 'folder'), mesh: new THREE.Group() }],
      ['model_nested', { data: makeStudioPart('model_nested', 'model', { parentId: 'folder_1' }), mesh: new THREE.Group() }],
      ['part_1', { data: makeStudioPart('part_1', 'block', { parentId: 'model_nested', position: { x: 20, y: 4, z: -10 } }), mesh: p1Mesh }],
      ['part_2', { data: makeStudioPart('part_2', 'block', { parentId: 'folder_1', position: { x: 24, y: 4, z: -10 } }), mesh: p2Mesh }]
    ]);

    expect(collectFramingMeshes(entries, ['folder_1']).length).toBeGreaterThanOrEqual(2);
    expect(frameSelectionOrWorkspace(rig, entries, ['folder_1'])).toBe(true);
    expect(rig.target.x).toBeCloseTo(22, 1);
    expect(rig.target.y).toBeCloseTo(4, 1);
    expect(rig.target.z).toBeCloseTo(-10, 1);

    // Empty selection falls back to workspace geometry
    rig.focus({ x: -100, y: 0, z: -100 }, 30);
    expect(frameSelectionOrWorkspace(rig, entries, [])).toBe(true);
    expect(rig.target.x).toBeCloseTo(22, 1);

    // Non-workspace / hidden items are skipped in empty fallback
    const hiddenOnly = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['hidden_part', { data: makeStudioPart('hidden_part', 'block', { visible: false }), mesh: p1Mesh }],
      ['storage_part', { data: makeStudioPart('storage_part', 'block', { serviceId: 'replicatedstorage' }), mesh: p2Mesh }]
    ]);
    expect(frameSelectionOrWorkspace(rig, hiddenOnly, [])).toBe(false);
    p1Mesh.geometry.dispose();
    p2Mesh.geometry.dispose();
  });

  it('StudioScene.focusSelection() frames nested model and falls back cleanly on empty selection', () => {
    const canvas = createMockCanvas(800, 600);
    const fakeWindow = createFakeEventTarget();
    withMockGlobals({ window: fakeWindow, document: { activeElement: null } }, () => {
      const studio = new StudioScene();
      studio.init(canvas as unknown as HTMLCanvasElement);
      studio.replaceAll([
        makeStudioPart('m_root', 'model'),
        makeStudioPart('m_child', 'block', { parentId: 'm_root', position: { x: 16, y: 3, z: 8 } })
      ]);
      studio.selectObject('m_root');
      studio.focusSelection();
      const rig = studio.getCameraRig()!;
      expect(rig.target.x).toBeCloseTo(16, 1);
      expect(rig.target.y).toBeCloseTo(3, 1);
      expect(rig.target.z).toBeCloseTo(8, 1);

      rig.focus({ x: -50, y: 0, z: -50 }, 15);
      studio.clearSelection();
      studio.focusSelection();
      expect(rig.target.x).toBeCloseTo(16, 1);
      studio.destroy();
    });
  });

  it('StudioCameraRig.dollyZoom() reverses near, far, and cursor-aim offsets without permanent drift', () => {
    const rig = new StudioCameraRig(new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000));
    rig.focus({ x: 2, y: 3, z: -4 }, 5);
    const startTarget = rig.target.clone();
    const forward = new THREE.Vector3(0, 0, -1);

    // Push past MIN_RADIUS (4.5) then reverse equally
    rig.dollyZoom(-120, forward);
    rig.dollyZoom(-120, forward);
    expect(rig.target.distanceTo(startTarget)).toBeGreaterThan(0.5);
    rig.dollyZoom(120, forward);
    rig.dollyZoom(120, forward);
    expect(rig.target.distanceTo(startTarget)).toBeLessThan(0.6);

    // Push past MAX_RADIUS (220) then reverse
    rig.focus({ x: 1, y: 2, z: 3 }, 120);
    for (let i = 0; i < 6; i++) rig.dollyZoom(240, forward);
    const farBeforeOverflow = rig.target.clone();
    rig.dollyZoom(240, forward);
    expect(rig.target.distanceTo(farBeforeOverflow)).toBeGreaterThan(1);
    rig.dollyZoom(-240, forward);
    expect(rig.target.distanceTo(farBeforeOverflow)).toBeLessThan(0.5);

    // Off-center cursor aim nudge unwinds cleanly to 0 when zooming back out to initial radius
    rig.focus({ x: 0, y: 2, z: 0 }, 40);
    const aimStart = rig.target.clone();
    const offRay = new THREE.Vector3(0.45, 0.2, -0.87).normalize();
    rig.dollyZoom(-180, offRay);
    expect(rig.target.distanceTo(aimStart)).toBeGreaterThan(0.1);
    while (rig.getState().radius < 40) {
      rig.dollyZoom(120, offRay);
    }
    expect(rig.target.distanceTo(aimStart)).toBeLessThan(1e-5);
  });

  it('preserves selection on >= 4px Baseplate/sky drag and fires onContextMenu/onViewportContextMenu only on stationary RMB', () => {
    const canvas = createMockCanvas(400, 400);
    const fakeWindow = createFakeEventTarget();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 6, 20);
    camera.lookAt(0, 4, 0);
    camera.updateMatrixWorld(true);

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(64, 1, 64));
    baseMesh.position.set(0, -0.5, 0);
    baseMesh.userData = { id: 'baseplate_grid_platform' };
    baseMesh.updateMatrixWorld(true);

    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['baseplate_grid_platform', {
        data: makeStudioPart('baseplate_grid_platform', 'platform', {
          name: 'Baseplate',
          position: { x: 0, y: -0.5, z: 0 },
          scale: { x: 64, y: 1, z: 64 }
        }),
        mesh: baseMesh
      }]
    ]);

    const onSelectSingle = vi.fn();
    const onClearSelect = vi.fn();
    const onContextMenu = vi.fn();
    const onViewportContextMenu = vi.fn();

    withMockGlobals({ window: fakeWindow }, () => {
      const detach1 = attachStudioScenePointer({
        canvas: canvas as unknown as HTMLCanvasElement,
        getScene: () => new THREE.Scene(),
        getCamera: () => camera,
        getEntries: () => entries,
        getBrush: () => null,
        isGizmoBusy: () => false,
        onDragEnd: vi.fn(),
        onContextMenu,
        getCameraRig: () => null,
        isFlyMode: () => false,
        onSelectSingle,
        onToggleSelect: vi.fn(),
        onClearSelect,
        onTerrainUpdate: vi.fn()
      });

      // >= 4px drag on Baseplate (lower half clientY=320) preserves selection
      canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 320 });
      fakeWindow.emit('pointermove', { button: 0, clientX: 220, clientY: 320 });
      fakeWindow.emit('pointerup', { button: 0, clientX: 220, clientY: 320 });
      expect(onSelectSingle).not.toHaveBeenCalled();

      // < 4px click on Baseplate selects Baseplate
      canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 320 });
      fakeWindow.emit('pointerup', { button: 0, clientX: 201, clientY: 321 });
      expect(onSelectSingle).toHaveBeenCalledWith('baseplate_grid_platform');

      // >= 4px drag on sky (upper half clientY=10) preserves selection
      canvas.emit('pointerdown', { button: 0, clientX: 200, clientY: 10 });
      fakeWindow.emit('pointermove', { button: 0, clientX: 220, clientY: 10 });
      fakeWindow.emit('pointerup', { button: 0, clientX: 220, clientY: 10 });
      expect(onClearSelect).not.toHaveBeenCalled();

      // >= 4px RMB drag suppresses context menu
      canvas.emit('pointerdown', { button: 2, clientX: 200, clientY: 320 });
      fakeWindow.emit('pointermove', { button: 2, clientX: 215, clientY: 325 });
      fakeWindow.emit('pointerup', { button: 2, clientX: 215, clientY: 325 });
      expect(onContextMenu).not.toHaveBeenCalled();

      // Stationary RMB (< 4px) on Baseplate fires onContextMenu
      canvas.emit('pointerdown', { button: 2, clientX: 200, clientY: 320 });
      fakeWindow.emit('pointerup', { button: 2, clientX: 202, clientY: 321 });
      expect(onContextMenu).toHaveBeenCalledWith('baseplate_grid_platform', 202, 321);
      detach1();

      // Fallback to onViewportContextMenu on sky (hitObjectId === null) when onContextMenu is omitted
      const detach2 = attachStudioScenePointer({
        canvas: canvas as unknown as HTMLCanvasElement,
        getScene: () => new THREE.Scene(),
        getCamera: () => camera,
        getEntries: () => entries,
        getBrush: () => null,
        isGizmoBusy: () => false,
        onDragEnd: vi.fn(),
        onViewportContextMenu,
        getCameraRig: () => null,
        isFlyMode: () => false,
        onSelectSingle: vi.fn(),
        onToggleSelect: vi.fn(),
        onClearSelect: vi.fn(),
        onTerrainUpdate: vi.fn()
      });
      canvas.emit('pointerdown', { button: 2, clientX: 10, clientY: 10 });
      fakeWindow.emit('pointerup', { button: 2, clientX: 11, clientY: 10 });
      expect(onViewportContextMenu).toHaveBeenCalledWith(null, 11, 10);
      detach2();
    });
    baseMesh.geometry.dispose();
  });

  it('configures anti-z-fighting StudioGroundGrid, toggles StudioScene grid, and renders RibbonGridToggle', () => {
    const grid = createStudioGroundGrid();
    const mat = grid.material as THREE.ShaderMaterial;
    expect(grid.name).toBe('StudioGroundGrid');
    expect(grid.visible).toBe(false);
    expect(grid.renderOrder).toBe(1);
    expect(mat).toBeInstanceOf(THREE.ShaderMaterial);
    expect(mat.polygonOffset).toBe(true);
    expect(mat.polygonOffsetFactor).toBe(-2);
    expect(mat.polygonOffsetUnits).toBe(-4);
    expect(mat.depthWrite).toBe(false);
    expect(mat.transparent).toBe(true);

    const testScene = new THREE.Scene();
    testScene.add(grid);
    grid.visible = true;
    const farCam = new THREE.PerspectiveCamera();
    farCam.position.set(100, 120, 100);
    updateStudioGroundGrid(testScene, farCam);
    expect((mat.uniforms.uCameraPos.value as THREE.Vector3).distanceTo(farCam.position)).toBeCloseTo(0, 5);
    expect(grid.position.y).toBeGreaterThan(0.004);
    expect(grid.position.y).toBeLessThanOrEqual(0.025);

    const canvas = createMockCanvas(800, 600);
    const fakeWindow = createFakeEventTarget();
    withMockGlobals({ window: fakeWindow, document: { activeElement: null } }, () => {
      const studio = new StudioScene();
      studio.init(canvas as unknown as HTMLCanvasElement);
      expect(studio.isGridVisible()).toBe(false);
      studio.setGridVisible(true);
      expect(studio.isGridVisible()).toBe(true);
      expect(studio.gridVisible).toBe(true);
      studio.setGridVisible(false);
      expect(studio.isGridVisible()).toBe(false);
      studio.destroy();
    });

    const htmlOff = renderToString(React.createElement(HomeGroups, { a: ribbonActions() }));
    expect(htmlOff).toContain('data-testid="studio-ribbon-grid-toggle"');
    expect(htmlOff).toContain('>Grid<');
    useStudioPreferences.setState({ showGrid: true });
    const htmlOn = renderToString(React.createElement(HomeGroups, { a: ribbonActions() }));
    expect(htmlOn).toContain('data-testid="studio-ribbon-grid-toggle"');
    expect(htmlOn).toContain('bg-studio-accent');
  });
});
