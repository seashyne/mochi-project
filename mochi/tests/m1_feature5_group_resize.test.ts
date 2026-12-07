// Milestone M1 regression tests for rotated group/Model one-sided resize and
// FaceResizeHandlesController mid-drag abort on disable or lock.

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FaceResizeHandlesController } from '../src/engine/studio/faceResizeHandles';
import {
  collectResizableTargets,
  computeGroupOneSidedResize,
  computeGroupResizeFrame
} from '../src/engine/studio/faceResizeGroupMath';
import type { FaceAxis } from '../src/engine/studio/faceResizeHelpers';
import type { StudioObject } from '../src/engine/studio/types';
import { createMockCanvas, makeStudioPart } from './e2e_r1_r4_helpers';

function measureWorldBox(
  objects: StudioObject[],
  meshById?: Map<string, THREE.Object3D>,
  frameQuat = new THREE.Quaternion()
): THREE.Box3 {
  const invQuat = frameQuat.clone().invert();
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();
  for (const obj of objects) {
    if (obj.type === 'model' && !obj.assetUrl) continue;
    const mesh = meshById?.get(obj.id);
    let bMin = new THREE.Vector3(-0.5, -0.5, -0.5);
    let bMax = new THREE.Vector3(0.5, 0.5, 0.5);
    if (mesh instanceof THREE.Mesh && mesh.geometry) {
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        bMin = mesh.geometry.boundingBox.min.clone();
        bMax = mesh.geometry.boundingBox.max.clone();
      }
    }
    const objQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ')
    );
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          pt.set(
            (xi === 0 ? bMin.x : bMax.x) * obj.scale.x,
            (yi === 0 ? bMin.y : bMax.y) * obj.scale.y,
            (zi === 0 ? bMin.z : bMax.z) * obj.scale.z
          ).applyQuaternion(objQuat).add(new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z)).applyQuaternion(invQuat);
          box.expandByPoint(pt);
        }
      }
    }
  }
  return box;
}

function runGroupResize(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  selectedIds: string[],
  axis: FaceAxis,
  sign: 1 | -1,
  delta: number,
  symmetric = false
) {
  const { targets, primary } = collectResizableTargets(entries, selectedIds);
  const frame = computeGroupResizeFrame(targets, primary, selectedIds.length)!;
  const updates = computeGroupOneSidedResize(
    targets.map((t) => ({
      id: t.data.id,
      startPos: { ...t.data.position },
      startScale: { ...t.data.scale },
      rotation: { ...t.data.rotation },
      isContainer: t.isContainer,
      bounds: t.bounds
    })),
    frame,
    axis,
    sign,
    delta,
    symmetric,
    null
  );
  const byId = new Map(updates.map((u) => [u.id, u.transform]));
  const updatedObjects = targets.map((t) => {
    const next = byId.get(t.data.id);
    return next ? { ...t.data, ...next } : t.data;
  });
  return { frame, updatedObjects };
}

describe('M1 Feature #5: Rotated Group Resize & Mid-Drag Guards', () => {
  it('pins opposite face (< 1e-4) and advances dragged face cleanly for rotated multi-select across axes and negative deltas', () => {
    const unitMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const p1 = makeStudioPart('p1', 'block', {
      position: { x: -2, y: 1, z: 0 },
      rotation: { x: 0, y: Math.PI / 4, z: 0 },
      scale: { x: 2, y: 2, z: 2 }
    });
    const p2 = makeStudioPart('p2', 'block', {
      position: { x: 3, y: 1, z: 1 },
      rotation: { x: 0.4, y: 1.1, z: -0.7 },
      scale: { x: 2, y: 3, z: 1.5 }
    });
    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['p1', { data: p1, mesh: unitMesh }],
      ['p2', { data: p2, mesh: unitMesh }]
    ]);

    const boxBefore = measureWorldBox([p1, p2]);
    const { updatedObjects } = runGroupResize(entries, ['p1', 'p2'], 'x', 1, 3.0);
    const boxAfter = measureWorldBox(updatedObjects);
    expect(Math.abs(boxAfter.min.x - boxBefore.min.x)).toBeLessThan(1e-4);
    expect(Math.abs(boxAfter.max.x - (boxBefore.max.x + 3.0))).toBeLessThan(1e-4);

    for (const axis of ['x', 'y', 'z'] as const) {
      for (const sign of [1, -1] as const) {
        for (const delta of [2.0, -1.2]) {
          const { updatedObjects: res } = runGroupResize(entries, ['p1', 'p2'], axis, sign, delta);
          const after = measureWorldBox(res);
          const oppErr = sign === 1
            ? Math.abs(after.min[axis] - boxBefore.min[axis])
            : Math.abs(after.max[axis] - boxBefore.max[axis]);
          expect(oppErr).toBeLessThan(1e-4);
          const dragErr = sign === 1
            ? Math.abs(after.max[axis] - (boxBefore.max[axis] + delta))
            : Math.abs(after.min[axis] - (boxBefore.min[axis] - delta));
          expect(dragErr).toBeLessThan(1e-4);
        }
      }
    }
    // Symmetric resize pins center (< 1e-4) and expands span by 2 * delta
    const { updatedObjects: symRes } = runGroupResize(entries, ['p1', 'p2'], 'x', 1, 1.5, true);
    const boxSym = measureWorldBox(symRes);
    const centerBefore = boxBefore.getCenter(new THREE.Vector3());
    const centerAfter = boxSym.getCenter(new THREE.Vector3());
    expect(Math.abs(centerAfter.x - centerBefore.x)).toBeLessThan(1e-4);
    expect(Math.abs(boxSym.getSize(new THREE.Vector3()).x - (boxBefore.getSize(new THREE.Vector3()).x + 3.0))).toBeLessThan(1e-4);
    unitMesh.geometry.dispose();
  });

  it('pins opposite face and avoids Y growth for Model with 45-deg rotated child (positive and shrinking deltas)', () => {
    const unitMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const model = makeStudioPart('m_rot_child', 'model', { rotation: { x: 0, y: 0, z: 0 } });
    const child = makeStudioPart('c1', 'block', {
      parentId: 'm_rot_child',
      position: { x: 0, y: 1, z: 0 },
      rotation: { x: 0, y: Math.PI / 4, z: 0 },
      scale: { x: 2, y: 2, z: 2 }
    });
    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['m_rot_child', { data: model, mesh: new THREE.Group() }],
      ['c1', { data: child, mesh: unitMesh }]
    ]);

    const boxBefore = measureWorldBox([child]);
    const sizeBefore = boxBefore.getSize(new THREE.Vector3());

    const { frame, updatedObjects } = runGroupResize(entries, ['m_rot_child'], 'x', 1, sizeBefore.x);
    const boxAfter = measureWorldBox(updatedObjects, undefined, frame.quat);
    const sizeAfter = boxAfter.getSize(new THREE.Vector3());
    expect(Math.abs(boxAfter.min.x - boxBefore.min.x)).toBeLessThan(1e-4);
    expect(Math.abs(boxAfter.max.x - (boxBefore.max.x + sizeBefore.x))).toBeLessThan(1e-4);
    expect(Math.abs(sizeAfter.y - sizeBefore.y)).toBeLessThan(1e-5);

    const { updatedObjects: shrunk } = runGroupResize(entries, ['m_rot_child'], 'x', 1, -2.5);
    const boxShrunk = measureWorldBox(shrunk);
    expect(Math.abs(boxShrunk.min.x - boxBefore.min.x)).toBeLessThan(1e-4);
    expect(Math.abs(boxShrunk.max.x - (boxBefore.max.x - 2.5))).toBeLessThan(1e-4);
    expect(Math.abs(boxShrunk.getSize(new THREE.Vector3()).y - sizeBefore.y)).toBeLessThan(1e-5);
    unitMesh.geometry.dispose();
  });

  it('scales strictly aligned axis with zero unselected growth for aligned multi-select and assetUrl Model', () => {
    const unitMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const a1 = makeStudioPart('a1', 'block', { position: { x: -2, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const a2 = makeStudioPart('a2', 'block', { position: { x: 2, y: 1, z: 1 }, scale: { x: 2, y: 3, z: 1 } });
    const assetGeo = new THREE.BoxGeometry(4, 2, 3);
    assetGeo.translate(0, 1, 0);
    const assetMesh = new THREE.Mesh(assetGeo);
    const assetModel = makeStudioPart('glb_m', 'model', {
      assetUrl: 'https://assets-game.lenout.com/test.glb',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0.4, y: 1.1, z: -0.7 },
      scale: { x: 1, y: 1, z: 1 }
    });
    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['a1', { data: a1, mesh: unitMesh }],
      ['a2', { data: a2, mesh: unitMesh }],
      ['glb_m', { data: assetModel, mesh: assetMesh }]
    ]);

    const alignedBefore = measureWorldBox([a1, a2]);
    const { updatedObjects: alignedAfter } = runGroupResize(entries, ['a1', 'a2'], 'x', 1, 3.0);
    const alignedBox = measureWorldBox(alignedAfter);
    expect(Math.abs(alignedBox.min.x - alignedBefore.min.x)).toBeLessThan(1e-5);
    expect(Math.abs(alignedBox.max.x - (alignedBefore.max.x + 3.0))).toBeLessThan(1e-5);
    expect(alignedBox.getSize(new THREE.Vector3()).y).toBeCloseTo(alignedBefore.getSize(new THREE.Vector3()).y, 5);
    expect(alignedBox.getSize(new THREE.Vector3()).z).toBeCloseTo(alignedBefore.getSize(new THREE.Vector3()).z, 5);

    const meshMap = new Map<string, THREE.Object3D>([['glb_m', assetMesh]]);
    const { frame: glbFrame, updatedObjects: glbAfter } = runGroupResize(entries, ['glb_m'], 'y', 1, 2.0);
    const glbBeforeLocal = measureWorldBox([assetModel], meshMap, glbFrame.quat);
    const glbBoxLocal = measureWorldBox(glbAfter, meshMap, glbFrame.quat);
    expect(Math.abs(glbBoxLocal.min.y - glbBeforeLocal.min.y)).toBeLessThan(1e-4);
    expect(Math.abs(glbBoxLocal.max.y - (glbBeforeLocal.max.y + 2.0))).toBeLessThan(1e-4);

    // Multi-select with rotated assetUrl Model uses world frame (identity quat)
    const multiBefore = measureWorldBox([assetModel, a1], meshMap);
    const { updatedObjects: multiAfter } = runGroupResize(entries, ['glb_m', 'a1'], 'y', 1, 2.0);
    const multiBox = measureWorldBox(multiAfter, meshMap);
    expect(Math.abs(multiBox.min.y - multiBefore.min.y)).toBeLessThan(1e-4);
    expect(Math.abs(multiBox.max.y - (multiBefore.max.y + 2.0))).toBeLessThan(1e-4);

    unitMesh.geometry.dispose();
    assetGeo.dispose();
  });

  it('aborts active drag in FaceResizeHandlesController when disabled or locked mid-drag via sync()', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 500);
    camera.position.set(0, 0, 12);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const canvas = createMockCanvas(800, 600) as unknown as HTMLCanvasElement;
    const unitMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const part = makeStudioPart('p_dyn', 'block', { position: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } });

    const handles = new FaceResizeHandlesController();
    handles.mount(scene);
    handles.sync({ target: part, mesh: unitMesh }, true, camera);

    const plusXAnchor = scene.getObjectByName('__mochi_face_resize_handles')!.children[0];
    plusXAnchor.updateMatrixWorld(true);
    const ndc = new THREE.Vector3().setFromMatrixPosition(plusXAnchor.matrixWorld).project(camera);
    const sx = (ndc.x + 1) * 0.5 * 800;
    const sy = (-ndc.y + 1) * 0.5 * 600;

    // Live sync of same unlocked part keeps drag active
    expect(handles.beginDrag(camera, canvas, sx, sy)).toBe(true);
    expect(handles.isDragging()).toBe(true);
    handles.sync({ target: { ...part, scale: { x: 2.5, y: 2, z: 2 } }, mesh: unitMesh }, true, camera);
    expect(handles.isDragging()).toBe(true);
    expect(handles.updateDrag(camera, canvas, sx + 30, sy, false, null)).not.toBeNull();

    // Locking mid-drag aborts activeDrag immediately
    handles.sync({ target: { ...part, locked: true }, mesh: unitMesh }, true, camera);
    expect(handles.isDragging()).toBe(false);
    expect(handles.updateDrag(camera, canvas, sx + 40, sy, false, null)).toBeNull();

    // Disabling mid-drag aborts activeDrag immediately
    handles.sync({ target: part, mesh: unitMesh }, true, camera);
    expect(handles.beginDrag(camera, canvas, sx, sy)).toBe(true);
    expect(handles.isDragging()).toBe(true);
    handles.sync({ target: part, mesh: unitMesh }, false, camera);
    expect(handles.isDragging()).toBe(false);
    expect(handles.updateDrag(camera, canvas, sx + 40, sy, false, null)).toBeNull();

    // Group mid-drag abort when targets become locked
    const p2 = makeStudioPart('p_dyn_2', 'block', { position: { x: 4, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const gEntries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['p_dyn', { data: part, mesh: unitMesh }],
      ['p_dyn_2', { data: p2, mesh: unitMesh }]
    ]);
    const gCollected = collectResizableTargets(gEntries, ['p_dyn', 'p_dyn_2']);
    const gFrame = computeGroupResizeFrame(gCollected.targets, gCollected.primary, 2)!;
    handles.sync({ target: null, group: { targets: gCollected.targets, frame: gFrame } }, true, camera);
    const gAnchor = scene.getObjectByName('__mochi_face_resize_handles')!.children[0];
    gAnchor.updateMatrixWorld(true);
    const gNdc = new THREE.Vector3().setFromMatrixPosition(gAnchor.matrixWorld).project(camera);
    expect(handles.beginDrag(camera, canvas, (gNdc.x + 1) * 400, (-gNdc.y + 1) * 300)).toBe(true);
    expect(handles.isDragging()).toBe(true);
    handles.sync(
      { target: null, group: { targets: gCollected.targets.map((t) => ({ ...t, data: { ...t.data, locked: true } })), frame: gFrame } },
      true,
      camera
    );
    expect(handles.isDragging()).toBe(false);
    expect(handles.updateDrag(camera, canvas, (gNdc.x + 1) * 400 + 30, (-gNdc.y + 1) * 300, false, null)).toBeNull();

    handles.dispose(scene);
    unitMesh.geometry.dispose();
  });
});
