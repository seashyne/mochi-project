// 6-Face One-Sided Resize Handles for Studio Parts, Multi-Select, and Model Groups.
// Pulling any face handle (+X/-X/+Y/-Y/+Z/-Z) extends only that face while locking the
// opposite face in place. Hold Ctrl/Cmd to scale symmetrically from the center.

import * as THREE from 'three';
import type { StudioObject, StudioVec3 } from './types';
import type { TransformUpdate } from './multiTransform';
import {
  buildNonDegenerateDragPlane,
  computeHandleScaleForAnchor,
  createFaceHandleVisuals,
  disposeFaceHandleVisuals,
  FACE_HANDLES,
  type FaceAxis,
  type FaceHandleSpec,
  type FaceHandleVisual
} from './faceResizeHelpers';
import {
  computeLocalUnitBounds,
  computeOneSidedResize,
  DEFAULT_UNIT_BOUNDS,
  NON_RESIZABLE_TYPES,
  type LocalUnitBounds,
  type OneSidedResizeParams
} from './faceResizeMath';
import {
  computeGroupOneSidedResize,
  type GroupResizeFrame,
  type GroupResizeSnapshot,
  type GroupResizeTarget
} from './faceResizeGroupMath';

export { FACE_HANDLES, computeLocalUnitBounds, computeOneSidedResize };
export type { FaceAxis, FaceHandleSpec, LocalUnitBounds, OneSidedResizeParams };

export interface FaceHandlesGroupContext {
  targets: GroupResizeTarget[];
  frame: GroupResizeFrame;
}

export type FaceHandlesSyncInput =
  | StudioObject
  | null
  | { target: StudioObject | null; mesh?: THREE.Object3D | null; group?: FaceHandlesGroupContext | null };

interface ActiveFaceDrag {
  mode: 'single' | 'group';
  objectId: string;
  axis: FaceAxis;
  sign: 1 | -1;
  startPos: StudioVec3;
  startScale: StudioVec3;
  rotation: StudioVec3;
  bounds: LocalUnitBounds;
  groupFrame?: GroupResizeFrame;
  groupSnapshots?: GroupResizeSnapshot[];
  axisOrigin: THREE.Vector3;
  axisWorldDir: THREE.Vector3;
  dragPlane: THREE.Plane;
  startT: number;
}

export interface FaceResizeDragResult {
  id: string;
  position: StudioVec3;
  scale: StudioVec3;
  rotation: StudioVec3;
  updates: TransformUpdate[];
}

function pointerRay(camera: THREE.Camera, canvas: HTMLCanvasElement, clientX: number, clientY: number): THREE.Raycaster | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(ndc, camera);
  return rc;
}

export class FaceResizeHandlesController {
  private group = new THREE.Group();
  private handles: FaceHandleVisual[] = [];
  private activeDrag: ActiveFaceDrag | null = null;
  private hoveredPick: THREE.Mesh | null = null;
  private target: StudioObject | null = null;
  private targetBounds: LocalUnitBounds = DEFAULT_UNIT_BOUNDS;
  private groupContext: FaceHandlesGroupContext | null = null;
  private visible = false;

  public mount(scene: THREE.Scene): void {
    this.group.name = '__mochi_face_resize_handles';
    this.group.userData.studioHelper = true;
    this.group.visible = false;
    this.handles = createFaceHandleVisuals(this.group);
    scene.add(this.group);
  }

  public sync(input: FaceHandlesSyncInput, enabled: boolean, camera: THREE.Camera | null): void {
    const isRich = input !== null && typeof input === 'object' && 'target' in input;
    const rawTarget = isRich ? input.target : input;
    const rawMesh = isRich ? (input.mesh ?? null) : null;
    const rawGroup = isRich ? (input.group ?? null) : null;

    if (!enabled) {
      this.target = null;
      this.groupContext = null;
      this.visible = false;
      this.group.visible = false;
      this.activeDrag = null;
      this.hoveredPick = null;
      return;
    }

    if (rawGroup && rawGroup.targets.some((t) => !t.isContainer && !t.data.locked)) {
      if (this.activeDrag) {
        const sameGroup =
          this.activeDrag.mode === 'group' &&
          this.activeDrag.groupSnapshots?.length === rawGroup.targets.length &&
          this.activeDrag.groupSnapshots.every((s, idx) => s.id === rawGroup.targets[idx]?.data.id);
        if (!sameGroup) this.activeDrag = null;
      }
      this.target = null;
      this.groupContext = rawGroup;
      this.visible = true;
      this.group.visible = true;
      this.group.position.set(rawGroup.frame.centerWorld.x, rawGroup.frame.centerWorld.y, rawGroup.frame.centerWorld.z);
      this.group.quaternion.copy(rawGroup.frame.quat);
      this.group.updateMatrixWorld(true);
      this.layoutHandles(camera, (spec) => spec.sign * rawGroup.frame.size[spec.axis] * 0.5);
      return;
    }

    this.groupContext = null;
    const valid = rawTarget && !rawTarget.locked && !NON_RESIZABLE_TYPES.has(rawTarget.type) ? rawTarget : null;
    this.target = valid;
    this.visible = Boolean(valid);
    this.group.visible = this.visible;
    if (!valid) {
      this.activeDrag = null;
      this.hoveredPick = null;
      return;
    }
    if (this.activeDrag && (this.activeDrag.mode !== 'single' || this.activeDrag.objectId !== valid.id)) {
      this.activeDrag = null;
    }

    this.targetBounds = computeLocalUnitBounds(rawMesh);
    this.group.position.set(valid.position.x, valid.position.y, valid.position.z);
    this.group.rotation.set(valid.rotation.x, valid.rotation.y, valid.rotation.z);
    this.group.updateMatrixWorld(true);
    this.layoutHandles(camera, (spec) => (spec.sign === 1 ? this.targetBounds.max[spec.axis] : this.targetBounds.min[spec.axis]) * Math.abs(valid.scale[spec.axis]));
  }

  private layoutHandles(camera: THREE.Camera | null, computeFaceOffset: (spec: FaceHandleSpec) => number): void {
    for (const h of this.handles) {
      const { spec, anchor, orb, rim, stem, pickMesh } = h;
      const faceOffset = computeFaceOffset(spec);
      const approxPos = new THREE.Vector3(spec.axis === 'x' ? faceOffset : 0, spec.axis === 'y' ? faceOffset : 0, spec.axis === 'z' ? faceOffset : 0);
      const handleScale = computeHandleScaleForAnchor(this.group, approxPos, camera);
      const pad = Math.max(0.22, 0.36 * handleScale);
      const centerOffset = faceOffset + spec.sign * pad;
      anchor.position.set(spec.axis === 'x' ? centerOffset : 0, spec.axis === 'y' ? centerOffset : 0, spec.axis === 'z' ? centerOffset : 0);

      const isActive = Boolean(this.activeDrag && this.activeDrag.axis === spec.axis && this.activeDrag.sign === spec.sign);
      const s = handleScale * (isActive || pickMesh === this.hoveredPick ? 1.32 : 1);
      orb.scale.setScalar(s);
      rim.scale.setScalar(s);
      pickMesh.scale.setScalar(handleScale * 1.15);

      const stemLen = Math.max(0.06, pad);
      const stemMid = -spec.sign * (stemLen * 0.5);
      stem.position.set(spec.axis === 'x' ? stemMid : 0, spec.axis === 'y' ? stemMid : 0, spec.axis === 'z' ? stemMid : 0);
      stem.scale.set(handleScale * 0.9, stemLen, handleScale * 0.9);
    }
  }

  public isDragging(): boolean { return this.activeDrag !== null; }
  public isHovered(): boolean { return this.hoveredPick !== null; }

  private raycastHandle(camera: THREE.Camera | null, canvas: HTMLCanvasElement, clientX: number, clientY: number) {
    if (!this.visible || !camera) return null;
    const rc = pointerRay(camera, canvas, clientX, clientY);
    if (!rc) return null;
    this.group.updateMatrixWorld(true);
    const hits = rc.intersectObjects(this.handles.map((h) => h.pickMesh), false);
    if (hits.length === 0) return null;
    const mesh = hits[0].object as THREE.Mesh;
    const found = this.handles.find((h) => h.pickMesh === mesh);
    return found ? { spec: found.spec, mesh, point: hits[0].point } : null;
  }

  public updateHover(camera: THREE.Camera | null, canvas: HTMLCanvasElement, clientX: number, clientY: number): boolean {
    if (!this.visible) {
      this.hoveredPick = null;
      return false;
    }
    if (this.activeDrag) return true;
    const hit = this.raycastHandle(camera, canvas, clientX, clientY);
    this.hoveredPick = hit ? hit.mesh : null;
    return this.hoveredPick !== null;
  }

  public beginDrag(camera: THREE.Camera | null, canvas: HTMLCanvasElement, clientX: number, clientY: number): boolean {
    if (!this.visible || !camera) return false;
    if (!this.groupContext && (!this.target || this.target.locked)) return false;
    const hit = this.raycastHandle(camera, canvas, clientX, clientY);
    if (!hit) return false;

    const { axis, sign } = hit.spec;
    const localVec = new THREE.Vector3(axis === 'x' ? sign : 0, axis === 'y' ? sign : 0, axis === 'z' ? sign : 0);
    if (this.groupContext) {
      const { frame, targets } = this.groupContext;
      const axisWorldDir = localVec.applyQuaternion(frame.quat).normalize();
      const axisOrigin = new THREE.Vector3(frame.centerWorld.x, frame.centerWorld.y, frame.centerWorld.z);
      this.activeDrag = {
        mode: 'group', objectId: targets[0].data.id, axis, sign,
        startPos: { ...frame.centerWorld }, startScale: { ...frame.size }, rotation: { x: 0, y: 0, z: 0 },
        bounds: DEFAULT_UNIT_BOUNDS, groupFrame: { ...frame, quat: frame.quat.clone() },
        groupSnapshots: targets.map((t) => ({ id: t.data.id, startPos: { ...t.data.position }, startScale: { ...t.data.scale }, rotation: { ...t.data.rotation }, isContainer: t.isContainer, bounds: t.bounds })),
        axisOrigin, axisWorldDir, dragPlane: buildNonDegenerateDragPlane(camera, axisWorldDir, hit.point),
        startT: new THREE.Vector3().subVectors(hit.point, axisOrigin).dot(axisWorldDir)
      };
      return true;
    }

    const target = this.target!;
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(target.rotation.x, target.rotation.y, target.rotation.z, 'XYZ'));
    const axisWorldDir = localVec.applyQuaternion(quat).normalize();
    const axisOrigin = new THREE.Vector3(target.position.x, target.position.y, target.position.z);
    this.activeDrag = {
      mode: 'single', objectId: target.id, axis, sign,
      startPos: { ...target.position }, startScale: { ...target.scale }, rotation: { ...target.rotation },
      bounds: this.targetBounds, axisOrigin, axisWorldDir,
      dragPlane: buildNonDegenerateDragPlane(camera, axisWorldDir, hit.point),
      startT: new THREE.Vector3().subVectors(hit.point, axisOrigin).dot(axisWorldDir)
    };
    return true;
  }

  public updateDrag(
    camera: THREE.Camera | null, canvas: HTMLCanvasElement, clientX: number, clientY: number,
    symmetric: boolean, snapStep: number | null
  ): FaceResizeDragResult | null {
    if (!this.visible || !this.activeDrag || !camera) return null;
    if (this.activeDrag.mode === 'single' && (!this.target || this.target.locked)) {
      this.activeDrag = null;
      return null;
    }
    if (this.activeDrag.mode === 'group' && (!this.groupContext || this.groupContext.targets.length === 0)) {
      this.activeDrag = null;
      return null;
    }
    const rc = pointerRay(camera, canvas, clientX, clientY);
    const hitPoint = new THREE.Vector3();
    if (!rc || !rc.ray.intersectPlane(this.activeDrag.dragPlane, hitPoint)) return null;
    const delta = new THREE.Vector3().subVectors(hitPoint, this.activeDrag.axisOrigin).dot(this.activeDrag.axisWorldDir) - this.activeDrag.startT;

    if (this.activeDrag.mode === 'group' && this.activeDrag.groupFrame && this.activeDrag.groupSnapshots) {
      const updates = computeGroupOneSidedResize(this.activeDrag.groupSnapshots, this.activeDrag.groupFrame, this.activeDrag.axis, this.activeDrag.sign, delta, symmetric, snapStep);
      const first = updates[0];
      return { id: first.id, position: first.transform.position, scale: first.transform.scale, rotation: first.transform.rotation, updates };
    }
    const result = computeOneSidedResize({
      startPos: this.activeDrag.startPos, startScale: this.activeDrag.startScale, rotation: this.activeDrag.rotation,
      axis: this.activeDrag.axis, sign: this.activeDrag.sign, delta, symmetric, snapStep, bounds: this.activeDrag.bounds
    });
    const transform = { position: result.position, scale: result.scale, rotation: this.activeDrag.rotation };
    return { id: this.activeDrag.objectId, ...transform, updates: [{ id: this.activeDrag.objectId, transform }] };
  }

  public endDrag(): void { this.activeDrag = null; }

  public dispose(scene: THREE.Scene | null): void {
    if (scene) scene.remove(this.group);
    disposeFaceHandleVisuals(this.handles);
    this.group.clear();
    this.handles = [];
    this.hoveredPick = null;
    this.activeDrag = null;
    this.groupContext = null;
  }
}
