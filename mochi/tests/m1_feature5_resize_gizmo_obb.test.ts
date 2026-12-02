// Milestone M1 dedicated tests for Feature #5:
// locked guards, non-unit/asymmetric single-side resize, empty/locked Model exclusions,
// group/multi-select resize + rebuildRevision preservation, XYZ handle removal, OBB SAT,
// and TransformControls translate onDirectDragEnd.

import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    info = { render: { calls: 10, triangles: 400, lines: 0, points: 0 }, memory: { textures: 1, geometries: 1 } };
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

import { FaceResizeHandlesController } from '../src/engine/studio/faceResizeHandles';
import { computeLocalUnitBounds, computeOneSidedResize } from '../src/engine/studio/faceResizeMath';
import {
  collectResizableTargets,
  computeGroupOneSidedResize,
  computeGroupResizeFrame
} from '../src/engine/studio/faceResizeGroupMath';
import { GizmoTransformBroker } from '../src/engine/studio/gizmoBroker';
import { TransformGizmoController } from '../src/engine/studio/transformGizmo';
import { computeOrientedWorldAabbHalfExtents, computeObbSeparationVector } from '../src/engine/studio/obbCollision';
import { resolveCollisionSeparation } from '../src/engine/studio/surfaceDrag';
import { buildPrimitiveMesh } from '../src/engine/studio/studioPrimitiveMeshes';
import { StudioScene } from '../src/engine/studio/studioScene';
import type { StudioObject } from '../src/engine/studio/types';
import { createFakeEventTarget, createMockCanvas, makeStudioPart, withMockGlobals } from './e2e_r1_r4_helpers';

describe('M1 Feature #5: Single-Side Resize, Gizmos, OBB & Auto-Weld', () => {
  it('blocks FaceResizeHandlesController and GizmoTransformBroker mutations on locked parts', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    const handles = new FaceResizeHandlesController();
    handles.mount(scene);
    const group = scene.getObjectByName('__mochi_face_resize_handles') as THREE.Group;
    const locked = makeStudioPart('p_locked', 'block', { locked: true });
    handles.sync(locked, true, camera);
    expect(group.visible).toBe(false);
    expect(handles.beginDrag(camera, createMockCanvas(400, 400) as unknown as HTMLCanvasElement, 200, 200)).toBe(false);
    handles.dispose(scene);

    const apply = vi.fn();
    const unlocked = makeStudioPart('p_unlocked', 'block', { position: { x: 4, y: 0, z: 0 } });
    const entries = new Map<string, StudioObject>([
      ['p_locked', locked],
      ['p_unlocked', unlocked]
    ]);
    const broker = new GizmoTransformBroker({
      getSelectedIds: () => ['p_locked', 'p_unlocked'],
      getObject: (id) => entries.get(id),
      getAllObjects: () => [...entries.values()],
      getMode: () => 'translate',
      apply
    });
    expect(broker.change({ position: { x: 5, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } })).toEqual([]);
    expect(apply).not.toHaveBeenCalled();

    const brokerUnlockPrimary = new GizmoTransformBroker({
      getSelectedIds: () => ['p_unlocked', 'p_locked'],
      getObject: (id) => entries.get(id),
      getAllObjects: () => [...entries.values()],
      getMode: () => 'translate',
      apply
    });
    brokerUnlockPrimary.setDragging(true);
    const updatedIds = brokerUnlockPrimary.change({
      position: { x: 6, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 2, y: 2, z: 2 }
    });
    expect(updatedIds).toEqual(['p_unlocked']);
    expect(updatedIds).not.toContain('p_locked');
  });

  it('computes non-unit/asymmetric local bounds and anchors opposite face for jump_pad, seat, coin, and hazard', () => {
    const mat = new THREE.MeshStandardMaterial();
    const jumpMesh = buildPrimitiveMesh(makeStudioPart('jp', 'jump_pad'), new THREE.Color('#22c55e'), mat);
    const jumpBounds = computeLocalUnitBounds(jumpMesh);
    expect(jumpBounds.min.x).toBeCloseTo(-0.7, 2);
    expect(jumpBounds.max.x).toBeCloseTo(0.7, 2);
    expect(jumpBounds.min.y).toBeCloseTo(-0.1, 2);
    expect(jumpBounds.max.y).toBeCloseTo(0.11, 2);

    const jpResized = computeOneSidedResize({
      startPos: { x: 0, y: 0, z: 0 },
      startScale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0 },
      axis: 'y',
      sign: 1,
      delta: 0.42,
      bounds: jumpBounds
    });
    const oldBottomY = jumpBounds.min.y * 1;
    const newBottomY = jpResized.position.y + jumpBounds.min.y * jpResized.scale.y;
    expect(newBottomY).toBeCloseTo(oldBottomY, 2);

    const seatMesh = buildPrimitiveMesh(makeStudioPart('st', 'seat'), new THREE.Color('#3b82f6'), mat);
    const seatBounds = computeLocalUnitBounds(seatMesh);
    expect(seatBounds.min.y).toBeCloseTo(-0.5, 2);
    expect(seatBounds.max.y).toBeCloseTo(1.125, 2);
    const stResized = computeOneSidedResize({
      startPos: { x: 0, y: 2, z: 0 },
      startScale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0 },
      axis: 'y',
      sign: -1,
      delta: 1.625,
      bounds: seatBounds
    });
    const oldTopY = 2 + seatBounds.max.y * 1;
    const newTopY = stResized.position.y + seatBounds.max.y * stResized.scale.y;
    expect(newTopY).toBeCloseTo(oldTopY, 2);

    const coinMesh = buildPrimitiveMesh(makeStudioPart('cn', 'coin'), new THREE.Color('#facc15'), mat);
    const coinBounds = computeLocalUnitBounds(coinMesh);
    expect(coinBounds.size.y).toBeCloseTo(0.2, 2);
    expect(coinBounds.size.x).toBeCloseTo(1, 2);

    const hazardMesh = buildPrimitiveMesh(makeStudioPart('hz', 'hazard'), new THREE.Color('#ef4444'), mat);
    const hazardBounds = computeLocalUnitBounds(hazardMesh);
    expect(hazardBounds.size).toEqual({ x: 1, y: 1, z: 1 });
    mat.dispose();
  });

  it('excludes empty Models and locked Model subtrees in collectResizableTargets and anchors opposite face on group resize', () => {
    const unitMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['empty_model', { data: makeStudioPart('empty_model', 'model'), mesh: new THREE.Group() }],
      ['locked_model', { data: makeStudioPart('locked_model', 'model', { locked: true }), mesh: new THREE.Group() }],
      ['locked_child', { data: makeStudioPart('locked_child', 'block', { parentId: 'locked_model' }), mesh: unitMesh }],
      ['rot_model', { data: makeStudioPart('rot_model', 'model', { rotation: { x: 0, y: Math.PI / 2, z: 0 } }), mesh: new THREE.Group() }],
      ['child_a', { data: makeStudioPart('child_a', 'block', { parentId: 'rot_model', position: { x: 0, y: 1, z: -2 }, scale: { x: 2, y: 2, z: 2 } }), mesh: unitMesh }],
      ['child_b', { data: makeStudioPart('child_b', 'block', { parentId: 'rot_model', position: { x: 0, y: 1, z: 2 }, scale: { x: 2, y: 2, z: 2 } }), mesh: unitMesh }]
    ]);

    expect(collectResizableTargets(entries, ['empty_model']).targets).toEqual([]);
    expect(collectResizableTargets(entries, ['locked_model']).targets).toEqual([]);

    const { targets, primary } = collectResizableTargets(entries, ['rot_model']);
    expect(targets.map((t) => t.data.id)).toEqual(['rot_model', 'child_a', 'child_b']);
    expect(targets[0].isContainer).toBe(true);

    const frame = computeGroupResizeFrame(targets, primary, 1)!;
    expect(frame).not.toBeNull();
    const updates = computeGroupOneSidedResize(
      targets.map((t) => ({
        id: t.data.id,
        startPos: { ...t.data.position },
        startScale: { ...t.data.scale },
        rotation: { ...t.data.rotation },
        isContainer: t.isContainer
      })),
      frame,
      'x',
      1,
      3,
      false,
      null
    );
    const modelUpdate = updates.find((u) => u.id === 'rot_model')!;
    expect(modelUpdate.transform.scale).toEqual({ x: 2, y: 2, z: 2 });
    const childA = updates.find((u) => u.id === 'child_a')!;
    const childB = updates.find((u) => u.id === 'child_b')!;
    // Rotated 90 deg around Y maps group +X onto world -Z, anchoring old +Z edge (child_b max z = +3)
    const newChildBMaxZ = childB.transform.position.z + childB.transform.scale.z * 0.5;
    expect(newChildBMaxZ).toBeCloseTo(3, 2);
    expect(childA.transform.position.z).toBeLessThan(childB.transform.position.z);
    unitMesh.geometry.dispose();
  });

  it('strips TransformControls center XYZ handle on init and scale mode', () => {
    const gizmo = new TransformGizmoController();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    const scene = new THREE.Scene();
    gizmo.init(camera, createMockCanvas() as unknown as HTMLCanvasElement, scene);
    expect(gizmo.hasScaleCenterHandle()).toBe(false);
    gizmo.setMode('scale');
    expect(gizmo.hasScaleCenterHandle()).toBe(false);
    gizmo.dispose(scene);
  });

  it('expands rotated world AABB half-extents and resolves rotated 45-deg OBB collisions via SAT', () => {
    const rot45 = { x: 0, y: Math.PI / 4, z: 0 };
    const halfExtents = computeOrientedWorldAabbHalfExtents({ x: 4, y: 2, z: 2 }, rot45);
    expect(halfExtents.x).toBeGreaterThan(2);
    expect(halfExtents.z).toBeGreaterThan(1.5);

    const sep = computeObbSeparationVector(
      { x: 0.5, y: 1, z: 0 }, { x: 2, y: 2, z: 2 }, rot45,
      { x: 0, y: 1, z: 0 }, { x: 2, y: 2, z: 2 }, rot45
    );
    expect(sep).not.toBeNull();

    const obstacle = makeStudioPart('obs', 'block', {
      position: { x: 0, y: 1, z: 0 },
      rotation: rot45,
      scale: { x: 2, y: 2, z: 2 }
    });
    const resolved = resolveCollisionSeparation({ x: 0.6, y: 1, z: 0 }, { x: 2, y: 2, z: 2 }, [obstacle], rot45);
    expect(computeObbSeparationVector(resolved, { x: 2, y: 2, z: 2 }, rot45, obstacle.position, obstacle.scale, rot45, 0.01)).toBeNull();
  });

  it('fires onDirectDragEnd only after TransformControls translate drag ends with changes', () => {
    const canvas = createMockCanvas(800, 600);
    const fakeWindow = createFakeEventTarget();
    withMockGlobals({ window: fakeWindow, document: { activeElement: null } }, () => {
      const studio = new StudioScene();
      const onDirectDragEnd = vi.fn();
      studio.init(canvas as unknown as HTMLCanvasElement);
      studio.setDirectDragEndCallback(onDirectDragEnd);
      studio.addObject(makeStudioPart('p_weld', 'block'));

      const internals = studio as unknown as {
        objectEntries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>;
        gizmo: {
          setMode: (m: 'translate' | 'rotate' | 'scale') => void;
          onChangeCallback: ((t: { position: StudioObject['position']; rotation: StudioObject['rotation']; scale: StudioObject['scale'] }) => void) | null;
          onDraggingCallback: ((dragging: boolean) => void) | null;
        };
      };
      const meshBefore = internals.objectEntries.get('p_weld')?.mesh;

      // Translate drag with movement fires onDirectDragEnd and preserves mesh identity (no rebuild)
      internals.gizmo.setMode('translate');
      internals.gizmo.onDraggingCallback?.(true);
      internals.gizmo.onChangeCallback?.({
        position: { x: 3, y: 1, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 2, y: 2, z: 2 }
      });
      internals.gizmo.onDraggingCallback?.(false);
      expect(internals.objectEntries.get('p_weld')?.mesh).toBe(meshBefore);
      expect(onDirectDragEnd).toHaveBeenCalledTimes(1);
      expect(onDirectDragEnd).toHaveBeenCalledWith('p_weld');

      // Rotate drag does not fire onDirectDragEnd
      onDirectDragEnd.mockClear();
      internals.gizmo.setMode('rotate');
      internals.gizmo.onDraggingCallback?.(true);
      internals.gizmo.onChangeCallback?.({
        position: { x: 3, y: 1, z: 0 },
        rotation: { x: 0, y: 0.5, z: 0 },
        scale: { x: 2, y: 2, z: 2 }
      });
      internals.gizmo.onDraggingCallback?.(false);
      expect(onDirectDragEnd).not.toHaveBeenCalled();

      // Translate drag with no onChange does not fire onDirectDragEnd
      internals.gizmo.setMode('translate');
      internals.gizmo.onDraggingCallback?.(true);
      internals.gizmo.onDraggingCallback?.(false);
      expect(onDirectDragEnd).not.toHaveBeenCalled();

      studio.destroy();
    });
  });
});
