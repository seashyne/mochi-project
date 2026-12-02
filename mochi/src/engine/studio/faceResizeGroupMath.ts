// Group and multi-selection bounding-box single-side resize math for Studio parts and Models.

import * as THREE from 'three';
import type { StudioObject, StudioVec3 } from './types';
import type { TransformUpdate } from './multiTransform';
import type { FaceAxis } from './faceResizeHelpers';
import {
  computeLocalUnitBounds,
  DEFAULT_UNIT_BOUNDS,
  NON_RESIZABLE_TYPES,
  type LocalUnitBounds
} from './faceResizeMath';

export interface GroupResizeTarget {
  data: StudioObject;
  bounds: LocalUnitBounds;
  isContainer: boolean;
}

export interface GroupResizeFrame {
  centerWorld: StudioVec3;
  quat: THREE.Quaternion;
  min: StudioVec3;
  max: StudioVec3;
  size: StudioVec3;
}

export interface GroupResizeSnapshot {
  id: string;
  startPos: StudioVec3;
  startScale: StudioVec3;
  rotation: StudioVec3;
  isContainer: boolean;
}

export function collectResizableTargets(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  selectedIds: string[]
): { targets: GroupResizeTarget[]; primary: StudioObject | null } {
  const childrenByParent = new Map<string, string[]>();
  for (const [id, entry] of entries) {
    const pid = entry.data.parentId;
    if (!pid) continue;
    const list = childrenByParent.get(pid);
    if (list) list.push(id);
    else childrenByParent.set(pid, [id]);
  }

  const visited = new Set<string>();
  const queue = [...selectedIds];
  const targets: GroupResizeTarget[] = [];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const entry = entries.get(id);
    if (entry?.data.locked) continue;
    if (entry && !NON_RESIZABLE_TYPES.has(entry.data.type)) {
      const isContainer = entry.data.type === 'model' && !entry.data.assetUrl;
      targets.push({
        data: entry.data,
        bounds: isContainer ? DEFAULT_UNIT_BOUNDS : computeLocalUnitBounds(entry.mesh),
        isContainer
      });
    }
    const kids = childrenByParent.get(id);
    if (kids) {
      for (const kid of kids) if (!visited.has(kid)) queue.push(kid);
    }
  }

  const hasSpatialPart = targets.some((t) => !t.isContainer);
  const primary = selectedIds.length === 1 ? entries.get(selectedIds[0])?.data ?? null : null;
  return { targets: hasSpatialPart ? targets : [], primary };
}

export function computeGroupResizeFrame(
  targets: GroupResizeTarget[],
  primary: StudioObject | null,
  selectedCount: number
): GroupResizeFrame | null {
  const spatial = targets.filter((t) => !t.isContainer);
  if (spatial.length === 0) return null;

  const quat = selectedCount === 1 && primary?.type === 'model'
    ? new THREE.Quaternion().setFromEuler(new THREE.Euler(primary.rotation.x, primary.rotation.y, primary.rotation.z, 'XYZ'))
    : new THREE.Quaternion();
  const invQuat = quat.clone().invert();
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();

  for (const t of spatial) {
    const { position, rotation, scale } = t.data;
    const objQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ'));
    const bMin = t.bounds.min;
    const bMax = t.bounds.max;
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          pt.set(
            (xi === 0 ? bMin.x : bMax.x) * scale.x,
            (yi === 0 ? bMin.y : bMax.y) * scale.y,
            (zi === 0 ? bMin.z : bMax.z) * scale.z
          ).applyQuaternion(objQuat).add(new THREE.Vector3(position.x, position.y, position.z)).applyQuaternion(invQuat);
          box.expandByPoint(pt);
        }
      }
    }
  }

  if (box.isEmpty()) return null;
  const centerLocal = box.getCenter(new THREE.Vector3());
  const centerWorld = centerLocal.clone().applyQuaternion(quat);
  const size = box.getSize(new THREE.Vector3());
  return {
    centerWorld: { x: centerWorld.x, y: centerWorld.y, z: centerWorld.z },
    quat,
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z },
    size: { x: Math.max(0.05, size.x), y: Math.max(0.05, size.y), z: Math.max(0.05, size.z) }
  };
}

export function computeGroupOneSidedResize(
  snapshots: GroupResizeSnapshot[],
  frame: GroupResizeFrame,
  axis: FaceAxis,
  sign: 1 | -1,
  delta: number,
  symmetric: boolean,
  snapStep: number | null,
  minSize = 0.1
): TransformUpdate[] {
  const boxSpan = Math.max(0.05, frame.size[axis]);
  const rawNext = symmetric ? boxSpan + delta * 2 : boxSpan + delta;
  let nextSpan = Math.max(minSize, rawNext);
  if (snapStep && snapStep > 0) {
    nextSpan = Math.max(minSize, Math.round(nextSpan / snapStep) * snapStep);
  }
  const ratio = nextSpan / boxSpan;
  const posAxisLocal = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  const axisWorldDir = posAxisLocal.clone().applyQuaternion(frame.quat).normalize();

  const centerLocal = new THREE.Vector3(
    (frame.min.x + frame.max.x) * 0.5,
    (frame.min.y + frame.max.y) * 0.5,
    (frame.min.z + frame.max.z) * 0.5
  );
  const anchorLocal = centerLocal.clone();
  if (!symmetric) {
    anchorLocal[axis] = sign === 1 ? frame.min[axis] : frame.max[axis];
  }
  const anchorWorld = anchorLocal.applyQuaternion(frame.quat);

  return snapshots.map((snap) => {
    const startPos = new THREE.Vector3(snap.startPos.x, snap.startPos.y, snap.startPos.z);
    const d = startPos.clone().sub(anchorWorld).dot(axisWorldDir);
    const nextPos = startPos.addScaledVector(axisWorldDir, d * (ratio - 1));

    let nextScale = { ...snap.startScale };
    if (!snap.isContainer) {
      const objQuatInv = new THREE.Quaternion()
        .setFromEuler(new THREE.Euler(snap.rotation.x, snap.rotation.y, snap.rotation.z, 'XYZ'))
        .invert();
      const localDir = axisWorldDir.clone().applyQuaternion(objQuatInv);
      const fx = 1 + (ratio - 1) * localDir.x * localDir.x;
      const fy = 1 + (ratio - 1) * localDir.y * localDir.y;
      const fz = 1 + (ratio - 1) * localDir.z * localDir.z;
      nextScale = {
        x: Number(Math.max(0.05, snap.startScale.x * fx).toFixed(3)),
        y: Number(Math.max(0.05, snap.startScale.y * fy).toFixed(3)),
        z: Number(Math.max(0.05, snap.startScale.z * fz).toFixed(3))
      };
    }
    return {
      id: snap.id,
      transform: {
        position: { x: Number(nextPos.x.toFixed(3)), y: Number(nextPos.y.toFixed(3)), z: Number(nextPos.z.toFixed(3)) },
        rotation: { ...snap.rotation },
        scale: nextScale
      }
    };
  });
}
