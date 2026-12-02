// 15-axis Separating Axis Theorem (SAT) OBB collision solver and oriented AABB bounds.

import * as THREE from 'three';
import type { StudioVec3 } from './types';

const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _euler = new THREE.Euler();

function getBoxAxes(rotation: StudioVec3, outQuat: THREE.Quaternion): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  _euler.set(rotation.x, rotation.y, rotation.z, 'XYZ');
  outQuat.setFromEuler(_euler);
  return [
    new THREE.Vector3(1, 0, 0).applyQuaternion(outQuat).normalize(),
    new THREE.Vector3(0, 1, 0).applyQuaternion(outQuat).normalize(),
    new THREE.Vector3(0, 0, 1).applyQuaternion(outQuat).normalize()
  ];
}

export function isNearZeroRotation(rot?: StudioVec3 | null): boolean {
  if (!rot) return true;
  return Math.abs(rot.x) + Math.abs(rot.y) + Math.abs(rot.z) < 1e-6;
}

/** Computes world axis-aligned half-extents enclosing an oriented box (`|R| * (|scale| * 0.5)`). */
export function computeOrientedWorldAabbHalfExtents(scale: StudioVec3, rotation: StudioVec3): StudioVec3 {
  const hx = Math.abs(scale.x) * 0.5;
  const hy = Math.abs(scale.y) * 0.5;
  const hz = Math.abs(scale.z) * 0.5;
  if (isNearZeroRotation(rotation)) return { x: hx, y: hy, z: hz };

  const [ux, uy, uz] = getBoxAxes(rotation, _quatA);
  return {
    x: Math.abs(ux.x) * hx + Math.abs(uy.x) * hy + Math.abs(uz.x) * hz,
    y: Math.abs(ux.y) * hx + Math.abs(uy.y) * hy + Math.abs(uz.y) * hz,
    z: Math.abs(ux.z) * hx + Math.abs(uy.z) * hy + Math.abs(uz.z) * hz
  };
}

/**
 * 15-axis 3D SAT separation vector pushing box A out of box B along the minimum
 * penetration axis, or `null` when separated (or penetration <= `eps`).
 */
export function computeObbSeparationVector(
  posA: StudioVec3,
  scaleA: StudioVec3,
  rotA: StudioVec3,
  posB: StudioVec3,
  scaleB: StudioVec3,
  rotB: StudioVec3,
  eps = 0.002
): StudioVec3 | null {
  const axesA = getBoxAxes(rotA, _quatA);
  const axesB = getBoxAxes(rotB, _quatB);
  const halfA = [Math.abs(scaleA.x) * 0.5, Math.abs(scaleA.y) * 0.5, Math.abs(scaleA.z) * 0.5];
  const halfB = [Math.abs(scaleB.x) * 0.5, Math.abs(scaleB.y) * 0.5, Math.abs(scaleB.z) * 0.5];
  const delta = new THREE.Vector3(posA.x - posB.x, posA.y - posB.y, posA.z - posB.z);

  const testAxes: THREE.Vector3[] = [...axesA, ...axesB];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const cross = new THREE.Vector3().crossVectors(axesA[i], axesB[j]);
      if (cross.lengthSq() > 1e-6) {
        testAxes.push(cross.normalize());
      }
    }
  }

  let minPen = Infinity;
  let bestAxis: THREE.Vector3 | null = null;

  for (const axis of testAxes) {
    const rA =
      halfA[0] * Math.abs(axis.dot(axesA[0])) +
      halfA[1] * Math.abs(axis.dot(axesA[1])) +
      halfA[2] * Math.abs(axis.dot(axesA[2]));
    const rB =
      halfB[0] * Math.abs(axis.dot(axesB[0])) +
      halfB[1] * Math.abs(axis.dot(axesB[1])) +
      halfB[2] * Math.abs(axis.dot(axesB[2]));
    const dist = Math.abs(delta.dot(axis));
    const pen = rA + rB - dist;
    if (pen <= eps) return null;
    if (pen < minPen) {
      minPen = pen;
      bestAxis = axis;
    }
  }

  if (!bestAxis || !Number.isFinite(minPen)) return null;
  const dir = delta.dot(bestAxis) >= 0 ? 1 : -1;
  return {
    x: bestAxis.x * minPen * dir,
    y: bestAxis.y * minPen * dir,
    z: bestAxis.z * minPen * dir
  };
}
