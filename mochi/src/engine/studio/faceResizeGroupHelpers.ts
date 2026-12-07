// Pure geometric scaling and bounding-box measurement helpers for group single-side resize.

import * as THREE from 'three';
import type { StudioVec3 } from './types';
import type { FaceAxis } from './faceResizeHelpers';
import type { LocalUnitBounds } from './faceResizeMath';

const MIN_PART_SCALE = 0.05;
const ALIGNED_DOT_THRESHOLD = 1 - 1e-4;
const FACE_AXES: FaceAxis[] = ['x', 'y', 'z'];

export function roundGroupCoord(value: number): number {
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function computeScaledPartAxes(
  startScale: StudioVec3,
  objQuat: THREE.Quaternion,
  bounds: LocalUnitBounds,
  axisWorldDir: THREE.Vector3,
  preferredAxis: FaceAxis,
  ratio: number
): StudioVec3 {
  const objQuatInv = objQuat.clone().invert();
  const localDir = axisWorldDir.clone().applyQuaternion(objQuatInv);
  const abs = { x: Math.abs(localDir.x), y: Math.abs(localDir.y), z: Math.abs(localDir.z) };
  const maxComp = Math.max(abs.x, abs.y, abs.z);
  const nextScale = { ...startScale };

  if (maxComp >= ALIGNED_DOT_THRESHOLD) {
    const aligned = abs.x >= abs.y && abs.x >= abs.z ? 'x' : abs.y >= abs.z ? 'y' : 'z';
    nextScale[aligned] = Math.max(MIN_PART_SCALE, startScale[aligned] * ratio);
  } else {
    const oldProj =
      abs.x * Math.max(1e-4, bounds.size.x) * startScale.x +
      abs.y * Math.max(1e-4, bounds.size.y) * startScale.y +
      abs.z * Math.max(1e-4, bounds.size.z) * startScale.z;
    let remDeltaProj = (ratio - 1) * oldProj;
    const ranked = [...FACE_AXES].sort((a, b) => {
      const diff = abs[b] - abs[a];
      if (Math.abs(diff) > 1e-5) return diff;
      if (a === preferredAxis) return -1;
      if (b === preferredAxis) return 1;
      return 0;
    });
    for (const k of ranked) {
      const eff = abs[k] * Math.max(1e-4, bounds.size[k]);
      if (abs[k] <= 1e-4 || eff <= 1e-6 || Math.abs(remDeltaProj) <= 1e-7) break;
      const raw = nextScale[k] + remDeltaProj / eff;
      const clamped = Math.max(MIN_PART_SCALE, raw);
      remDeltaProj -= (clamped - nextScale[k]) * eff;
      nextScale[k] = clamped;
      if (remDeltaProj > 0) break;
    }
  }

  return {
    x: roundGroupCoord(nextScale.x),
    y: roundGroupCoord(nextScale.y),
    z: roundGroupCoord(nextScale.z)
  };
}

export function measureUpdatedGroupBox(
  items: Array<{ pos: THREE.Vector3; scale: StudioVec3; objQuat: THREE.Quaternion; bounds: LocalUnitBounds; isContainer: boolean }>,
  frameQuat: THREE.Quaternion
): THREE.Box3 {
  const invQuat = frameQuat.clone().invert();
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();
  for (const item of items) {
    if (item.isContainer) continue;
    const { min: bMin, max: bMax } = item.bounds;
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          pt.set(
            (xi === 0 ? bMin.x : bMax.x) * item.scale.x,
            (yi === 0 ? bMin.y : bMax.y) * item.scale.y,
            (zi === 0 ? bMin.z : bMax.z) * item.scale.z
          ).applyQuaternion(item.objQuat).add(item.pos).applyQuaternion(invQuat);
          box.expandByPoint(pt);
        }
      }
    }
  }
  return box;
}
