// Mathematical helpers for single-side face resizing across unit and non-unit/asymmetric
// Studio geometries. Group/multi-select bounding-box resize lives in faceResizeGroupMath.ts.

import * as THREE from 'three';
import type { StudioObject, StudioObjectType, StudioVec3 } from './types';
import type { FaceAxis } from './faceResizeHelpers';

export interface LocalUnitBounds {
  min: StudioVec3;
  max: StudioVec3;
  size: StudioVec3;
}

export const DEFAULT_UNIT_BOUNDS: LocalUnitBounds = {
  min: { x: -0.5, y: -0.5, z: -0.5 },
  max: { x: 0.5, y: 0.5, z: 0.5 },
  size: { x: 1, y: 1, z: 1 }
};

export type SizeAnchorMode = 'pos' | 'center' | 'neg';

const COIN_UNIT_BOUNDS: LocalUnitBounds = {
  min: { x: -0.1, y: -0.5, z: -0.5 },
  max: { x: 0.1, y: 0.5, z: 0.5 },
  size: { x: 0.2, y: 1, z: 1 }
};

const JUMP_PAD_UNIT_BOUNDS: LocalUnitBounds = {
  min: { x: -0.7, y: -0.1, z: -0.7 },
  max: { x: 0.7, y: 0.11, z: 0.7 },
  size: { x: 1.4, y: 0.21, z: 1.4 }
};

export function getObjectLocalUnitBounds(type: StudioObjectType): LocalUnitBounds {
  if (type === 'coin') return COIN_UNIT_BOUNDS;
  if (type === 'jump_pad') return JUMP_PAD_UNIT_BOUNDS;
  return DEFAULT_UNIT_BOUNDS;
}

export const NON_RESIZABLE_TYPES = new Set([
  'terrain', 'constraint', 'particle', 'sound', 'light', 'folder',
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight',
  'module_script', 'script', 'local_script', 'remote_event', 'remote_function', 'bindable_event'
]);

export interface OneSidedResizeParams {
  startPos: StudioVec3;
  startScale: StudioVec3;
  rotation: StudioVec3;
  axis: FaceAxis;
  sign: 1 | -1;
  delta: number;
  symmetric?: boolean;
  snapStep?: number | null;
  minSize?: number;
  bounds?: LocalUnitBounds;
}

const _corner = new THREE.Vector3();
const _box = new THREE.Box3();
const _rel = new THREE.Matrix4();

/** Measures the unscaled local-space bounding box of a Studio mesh/group hierarchy. */
export function computeLocalUnitBounds(mesh: THREE.Object3D | null): LocalUnitBounds {
  if (!mesh) return DEFAULT_UNIT_BOUNDS;
  _box.makeEmpty();
  let foundMesh = false;

  mesh.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) return;
    if (child.userData?.studioHelper || child.userData?.isEditorHelper || child.name === 'TerrainWaterSurface') return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    const bb = child.geometry.boundingBox;
    if (!bb || bb.isEmpty()) return;

    _rel.identity();
    let cur: THREE.Object3D | null = child;
    while (cur && cur !== mesh) {
      cur.updateMatrix();
      _rel.premultiply(cur.matrix);
      cur = cur.parent;
    }

    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          _corner.set(
            xi === 0 ? bb.min.x : bb.max.x,
            yi === 0 ? bb.min.y : bb.max.y,
            zi === 0 ? bb.min.z : bb.max.z
          ).applyMatrix4(_rel);
          _box.expandByPoint(_corner);
          foundMesh = true;
        }
      }
    }
  });

  if (!foundMesh || _box.isEmpty()) return DEFAULT_UNIT_BOUNDS;
  return {
    min: { x: _box.min.x, y: _box.min.y, z: _box.min.z },
    max: { x: _box.max.x, y: _box.max.y, z: _box.max.z },
    size: {
      x: Math.max(1e-4, _box.max.x - _box.min.x),
      y: Math.max(1e-4, _box.max.y - _box.min.y),
      z: Math.max(1e-4, _box.max.z - _box.min.z)
    }
  };
}

export function computeOneSidedResize(params: OneSidedResizeParams): {
  position: StudioVec3;
  scale: StudioVec3;
} {
  const {
    startPos, startScale, rotation, axis, sign, delta,
    symmetric = false, snapStep = null, minSize = 0.1, bounds = DEFAULT_UNIT_BOUNDS
  } = params;

  const span = Math.max(1e-4, bounds.size[axis]);
  const scaleDelta = delta / span;
  const rawNext = symmetric ? startScale[axis] + scaleDelta * 2 : startScale[axis] + scaleDelta;
  let nextSize = Math.max(minSize, rawNext);
  if (snapStep && snapStep > 0) {
    const snappedWorld = Math.round((nextSize * span) / snapStep) * snapStep;
    nextSize = Math.max(minSize, snappedWorld / span);
  }
  const actualScaleDelta = nextSize - startScale[axis];
  const scale: StudioVec3 = {
    x: axis === 'x' ? Number(nextSize.toFixed(3)) : startScale.x,
    y: axis === 'y' ? Number(nextSize.toFixed(3)) : startScale.y,
    z: axis === 'z' ? Number(nextSize.toFixed(3)) : startScale.z
  };

  if (symmetric || Math.abs(actualScaleDelta) < 1e-6) {
    return { position: { ...startPos }, scale };
  }

  const posLocalDir = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ'));
  posLocalDir.applyQuaternion(quat).normalize();
  const axisShift = (sign === 1 ? -bounds.min[axis] : -bounds.max[axis]) * actualScaleDelta;

  return {
    position: {
      x: Number((startPos.x + posLocalDir.x * axisShift).toFixed(3)),
      y: Number((startPos.y + posLocalDir.y * axisShift).toFixed(3)),
      z: Number((startPos.z + posLocalDir.z * axisShift).toFixed(3))
    },
    scale
  };
}

/** Applies a Properties `Size` edit using single-side face anchoring (or center scaling). */
export function applySizeChange(
  object: Pick<StudioObject, 'type' | 'position' | 'rotation' | 'scale'>,
  nextScale: StudioVec3,
  anchorMode: SizeAnchorMode = 'pos',
  minSize = 0.05
): { position: StudioVec3; scale: StudioVec3 } {
  const clampScale = (v: number) => Number(Math.max(minSize, Number.isFinite(v) ? v : minSize).toFixed(3));
  if (anchorMode === 'center') {
    return {
      position: { ...object.position },
      scale: {
        x: clampScale(nextScale.x),
        y: clampScale(nextScale.y),
        z: clampScale(nextScale.z)
      }
    };
  }
  const bounds = getObjectLocalUnitBounds(object.type);
  const sign: 1 | -1 = anchorMode === 'neg' ? -1 : 1;
  let curPos = { ...object.position };
  let curScale = { ...object.scale };
  for (const axis of ['x', 'y', 'z'] as const) {
    const target = clampScale(nextScale[axis]);
    if (Math.abs(target - curScale[axis]) <= 1e-6) continue;
    const delta = (target - curScale[axis]) * bounds.size[axis];
    const resized = computeOneSidedResize({
      startPos: curPos,
      startScale: curScale,
      rotation: object.rotation,
      axis,
      sign,
      delta,
      minSize,
      bounds
    });
    curPos = resized.position;
    curScale = resized.scale;
  }
  return { position: curPos, scale: curScale };
}
