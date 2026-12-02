// Part Manipulation & Viewport UX: clean default grid, OBB selection box, local/clean rotate gizmo,
// quaternion group orbit, offset-preserving surface drag, and face resize handles.

import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_STUDIO_PREFERENCES, sanitizeStudioPreferences } from '../src/store/useStudioPreferences';
import { SelectionOverlay } from '../src/engine/studio/selectionOverlay';
import { TransformGizmoController } from '../src/engine/studio/transformGizmo';
import { computeMultiTransform, type TransformSnapshot } from '../src/engine/studio/multiTransform';
import { FaceResizeHandlesController, computeOneSidedResize } from '../src/engine/studio/faceResizeHandles';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { raycastSurfaceDragPosition } from '../src/engine/studio/surfaceDrag';
import type { StudioObject } from '../src/engine/studio/types';

function makeMockCanvas(width = 800, height = 600): HTMLCanvasElement {
  return {
    style: {} as CSSStyleDeclaration,
    width,
    height,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn()
  } as unknown as HTMLCanvasElement;
}

describe('Part manipulation and clean viewport defaults', () => {
  it('hides ground wireframe grid by default and allows opt-in toggle', () => {
    expect(DEFAULT_STUDIO_PREFERENCES.showGrid).toBe(false);
    expect(sanitizeStudioPreferences({ showGrid: true }).showGrid).toBe(true);
  });

  it('draws a snug oriented bounding box (OBB) matching rotated part quaternion', () => {
    const scene = new THREE.Scene();
    const part = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    part.scale.set(64, 3.32, 64);
    part.rotation.set(-0.15, 0.5, 0.6, 'XYZ');
    part.position.set(10, -2, 0);

    const overlay = new SelectionOverlay();
    overlay.mount(scene);
    overlay.show([part]);
    expect(overlay.count()).toBe(1);

    const helper = scene.children.find((c) => c.name === 'StudioSelectionOBB') as THREE.LineSegments;
    expect(helper).toBeDefined();
    expect(Math.abs(helper.quaternion.dot(part.quaternion))).toBeCloseTo(1, 5);
    expect(helper.scale.x).toBeCloseTo(64.05, 2);
    expect(helper.scale.y).toBeCloseTo(3.37, 2);
    expect(helper.scale.z).toBeCloseTo(64.05, 2);

    part.rotation.set(0.25, -0.4, 0.1, 'XYZ');
    overlay.update();
    expect(Math.abs(helper.quaternion.dot(part.quaternion))).toBeCloseTo(1, 5);

    overlay.dispose();
    expect(overlay.count()).toBe(0);
    part.geometry.dispose();
    (part.material as THREE.Material).dispose();
  });

  it('defaults transform gizmo to local space with free-ball XYZE and screen E rings disabled', () => {
    const gizmo = new TransformGizmoController();
    expect(gizmo.getSpace()).toBe('local');
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    const scene = new THREE.Scene();
    gizmo.init(camera, makeMockCanvas(), scene);

    expect(gizmo.getSpace()).toBe('local');
    expect(gizmo.isShowXYZE()).toBe(false);
    expect(gizmo.isShowE()).toBe(false);
    gizmo.dispose(scene);
  });

  it('orbits sibling parts around primary pivot during multi-selection rotation', () => {
    const snap: TransformSnapshot = new Map([
      ['p1', { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } }],
      ['p2', { position: { x: 4, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }]
    ]);

    const updates = computeMultiTransform(snap, 'p1', {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: Math.PI / 2, z: 0 },
      scale: { x: 2, y: 2, z: 2 }
    }, 'rotate');

    const child = updates.find((u) => u.id === 'p2')!;
    expect(child.transform.position.x).toBeCloseTo(0, 4);
    expect(child.transform.position.z).toBeCloseTo(-4, 4);
    expect(child.transform.rotation.y).toBeCloseTo(Math.PI / 2, 4);
  });

  it('preserves tangent grabOffset during direct surface drag so large parts do not snap center to cursor', () => {
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 500);
    camera.position.set(0, 10, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const canvas = makeMockCanvas(800, 600);
    const floorObj: StudioObject = {
      id: 'floor', name: 'Baseplate', type: 'platform',
      position: { x: 0, y: -0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 64, y: 1, z: 64 },
      color: '#555555'
    };
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    floorMesh.position.set(0, -0.5, 0);
    floorMesh.scale.set(64, 1, 64);
    floorMesh.updateMatrixWorld();

    const boxObj: StudioObject = {
      id: 'box', name: 'Part', type: 'block',
      position: { x: 2, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 4, y: 1, z: 4 },
      color: '#38bdf8'
    };
    const entries = new Map<string, { data: StudioObject; mesh: THREE.Object3D }>([
      ['floor', { data: floorObj, mesh: floorMesh }],
      ['box', { data: boxObj, mesh: new THREE.Mesh() }]
    ]);

    const next = raycastSurfaceDragPosition({
      camera,
      canvas,
      entries,
      clientX: 400,
      clientY: 300,
      dragged: boxObj,
      snapStep: null,
      collisionsEnabled: false,
      grabOffset: { x: -1.5, y: 0.2, z: 0.75 }
    });

    expect(next).not.toBeNull();
    expect(next!.x).toBeCloseTo(-1.5, 2);
    expect(next!.y).toBeCloseTo(0.5, 2);
    expect(next!.z).toBeCloseTo(0.75, 2);
    floorMesh.geometry.dispose();
  });

  it('builds stemmed 6-face resize handles with generous pick proxies and disposes cleanly', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(0, 8, 12);

    const handles = new FaceResizeHandlesController();
    handles.mount(scene);
    const group = scene.getObjectByName('__mochi_face_resize_handles') as THREE.Group;
    expect(group).toBeDefined();
    expect(group.children).toHaveLength(6);
    expect(group.children[0].children).toHaveLength(4); // stem + rim + orb + pickMesh

    const part: StudioObject = {
      id: 'p1', name: 'Part', type: 'block',
      position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 4, y: 2, z: 4 },
      color: '#ef4444'
    };
    handles.sync(part, true, camera);
    expect(group.visible).toBe(true);

    handles.dispose(scene);
    expect(scene.getObjectByName('__mochi_face_resize_handles')).toBeUndefined();
  });

  it('disables hidden scale TransformGizmo controls so invisible XYZ handle never scales all sides together', () => {
    const gizmo = new TransformGizmoController();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    gizmo.init(camera, makeMockCanvas(), scene);
    gizmo.attach(mesh);
    expect(gizmo.isEnabled()).toBe(true);

    gizmo.setMode('scale');
    gizmo.setVisible(false);
    expect(gizmo.isEnabled()).toBe(false);

    const resize = computeOneSidedResize({
      startPos: { x: 0, y: 0, z: 0 },
      startScale: { x: 10, y: 4, z: 8 },
      rotation: { x: 0, y: 0, z: 0 },
      axis: 'x',
      sign: 1,
      delta: 6
    });
    expect(resize.scale).toEqual({ x: 16, y: 4, z: 8 });
    expect(resize.position).toEqual({ x: 3, y: 0, z: 0 });

    gizmo.dispose(scene);
    mesh.geometry.dispose();
  });

  it('supports free-look without moving eye, continuous dolly zoom past target, and arrow key flight', () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    const rig = new StudioCameraRig(camera);
    const eyeBefore = camera.position.clone();

    rig.look(120, -40);
    expect(camera.position.x).toBeCloseTo(eyeBefore.x, 4);
    expect(camera.position.y).toBeCloseTo(eyeBefore.y, 4);
    expect(camera.position.z).toBeCloseTo(eyeBefore.z, 4);

    // Zoom past minimum spherical radius keeps advancing camera smoothly along view ray.
    rig.focus({ x: 0, y: 2, z: 0 }, 4.5);
    const targetBefore = { ...rig.getState().target };
    rig.dollyZoom(-200, new THREE.Vector3(0, 0, -1));
    expect(rig.getState().target.z).toBeLessThan(targetBefore.z);

    // Arrow key navigation + Shift slow flight.
    const afterDollyZ = rig.getState().target.z;
    rig.setKey('ArrowUp', true);
    rig.advance(0.1);
    const normalPos = rig.getState().target.z;
    const normalDelta = Math.abs(normalPos - afterDollyZ);
    rig.setKey('Shift', true);
    rig.advance(0.1);
    const slowDelta = Math.abs(rig.getState().target.z - normalPos);
    expect(normalDelta).toBeGreaterThan(0);
    expect(slowDelta).toBeLessThan(normalDelta);
  });
});
