// Pure delta maths for dragging a gizmo with several objects selected. The
// primary object's transform is authoritative; siblings translate, orbit around
// the primary pivot with quaternion delta, or scale proportionally from pivot.

import * as THREE from 'three';
import type { GizmoMode, GizmoTransformEvent } from './transformGizmo';
import type { StudioVec3 } from './types';

export interface TransformUpdate {
  id: string;
  transform: GizmoTransformEvent;
}

export type TransformSnapshot = Map<string, GizmoTransformEvent>;

function add(a: StudioVec3, b: StudioVec3, sign = 1): StudioVec3 {
  return { x: a.x + sign * b.x, y: a.y + sign * b.y, z: a.z + sign * b.z };
}

function subtract(a: StudioVec3, b: StudioVec3): StudioVec3 {
  return add(a, b, -1);
}

function cleanFloat(value: number): number {
  const rounded = Math.round(value * 1e9) / 1e9;
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}

function scaleFactor(next: StudioVec3, base: StudioVec3): StudioVec3 {
  const ratio = (n: number, b: number) => (Math.abs(b) < 1e-6 ? 1 : n / b);
  return {
    x: ratio(next.x, base.x),
    y: ratio(next.y, base.y),
    z: ratio(next.z, base.z)
  };
}

function toQuat(r: StudioVec3): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x, r.y, r.z, 'XYZ'));
}

/**
 * `snapshots` holds every selected object's transform at drag start, so the
 * result never accumulates frame-to-frame drift. Rotating or scaling orbits sibling
 * positions around the primary pivot just like a unified Model transform.
 */
export function computeMultiTransform(
  snapshots: TransformSnapshot,
  primaryId: string,
  next: GizmoTransformEvent,
  mode: GizmoMode
): TransformUpdate[] {
  const primaryBase = snapshots.get(primaryId);
  if (!primaryBase) return [{ id: primaryId, transform: next }];

  const dPos = subtract(next.position, primaryBase.position);
  const qDelta = mode === 'rotate' ? toQuat(next.rotation).multiply(toQuat(primaryBase.rotation).invert()) : null;
  const sRatio = mode === 'scale' ? scaleFactor(next.scale, primaryBase.scale) : null;
  const updates: TransformUpdate[] = [{ id: primaryId, transform: next }];

  const _offset = new THREE.Vector3();
  const _euler = new THREE.Euler();

  for (const [id, base] of snapshots) {
    if (id === primaryId) continue;
    const transform: GizmoTransformEvent = {
      position: { ...base.position },
      rotation: { ...base.rotation },
      scale: { ...base.scale }
    };
    if (mode === 'translate') {
      transform.position = add(base.position, dPos);
    } else if (mode === 'rotate' && qDelta) {
      _offset.set(
        base.position.x - primaryBase.position.x,
        base.position.y - primaryBase.position.y,
        base.position.z - primaryBase.position.z
      ).applyQuaternion(qDelta);
      transform.position = {
        x: cleanFloat(next.position.x + _offset.x),
        y: cleanFloat(next.position.y + _offset.y),
        z: cleanFloat(next.position.z + _offset.z)
      };
      const qChild = qDelta.clone().multiply(toQuat(base.rotation));
      _euler.setFromQuaternion(qChild, 'XYZ');
      transform.rotation = {
        x: cleanFloat(_euler.x),
        y: cleanFloat(_euler.y),
        z: cleanFloat(_euler.z)
      };
    } else if (sRatio) {
      transform.position = {
        x: cleanFloat(next.position.x + (base.position.x - primaryBase.position.x) * sRatio.x),
        y: cleanFloat(next.position.y + (base.position.y - primaryBase.position.y) * sRatio.y),
        z: cleanFloat(next.position.z + (base.position.z - primaryBase.position.z) * sRatio.z)
      };
      transform.scale = {
        x: Math.max(0.01, base.scale.x * sRatio.x),
        y: Math.max(0.01, base.scale.y * sRatio.y),
        z: Math.max(0.01, base.scale.z * sRatio.z)
      };
    }
    updates.push({ id, transform });
  }
  return updates;
}
