// Surface-snapping direct part dragging and collision-aware placement solver.
// Dragged parts snap flush onto any surface normal (stacking on top of blocks,
// attaching to walls, seating on ramps) and resolve AABB/OBB collisions.

import * as THREE from 'three';
import type { StudioObject, StudioVec3 } from './types';
import { filterDragObstaclesWasm } from './surfaceDragBroadphase';
import { computeObbSeparationVector, isNearZeroRotation } from './obbCollision';

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ZERO_ROT: StudioVec3 = { x: 0, y: 0, z: 0 };

const NON_SOLID_TYPES = new Set([
  'light', 'particle', 'sound', 'constraint', 'folder', 'model',
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight',
  'module_script', 'script', 'local_script', 'remote_event', 'remote_function', 'bindable_event'
]);

/** Projects an oriented box's half-extents onto a unit world normal. */
export function orientedHalfExtentAlongNormal(
  scale: StudioVec3,
  rotation: StudioVec3,
  normal: StudioVec3
): number {
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ')
  );
  const ux = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
  const uy = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
  const uz = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
  const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();

  return (
    Math.abs(n.dot(ux)) * (Math.abs(scale.x) * 0.5) +
    Math.abs(n.dot(uy)) * (Math.abs(scale.y) * 0.5) +
    Math.abs(n.dot(uz)) * (Math.abs(scale.z) * 0.5)
  );
}

/** Pure TypeScript AABB/OBB separation reference over the provided obstacle list. */
export function resolveCollisionSeparationTs(
  candidatePos: StudioVec3,
  candidateScale: StudioVec3,
  obstacles: StudioObject[],
  candidateRotation: StudioVec3 = ZERO_ROT
): StudioVec3 {
  const pos = { ...candidatePos };
  const hx = Math.abs(candidateScale.x) * 0.5;
  const hy = Math.abs(candidateScale.y) * 0.5;
  const hz = Math.abs(candidateScale.z) * 0.5;
  const candZero = isNearZeroRotation(candidateRotation);
  const eps = 0.002;

  for (let iter = 0; iter < 4; iter++) {
    let pushed = false;
    for (const obs of obstacles) {
      if (obs.canCollide === false || NON_SOLID_TYPES.has(obs.type)) continue;
      if ((obs.serviceId ?? 'workspace') !== 'workspace') continue;

      if (candZero && isNearZeroRotation(obs.rotation)) {
        const ox = Math.abs(obs.scale.x) * 0.5;
        const oy = Math.abs(obs.scale.y) * 0.5;
        const oz = Math.abs(obs.scale.z) * 0.5;
        const dx = pos.x - obs.position.x;
        const dy = pos.y - obs.position.y;
        const dz = pos.z - obs.position.z;
        const penX = hx + ox - Math.abs(dx);
        const penY = hy + oy - Math.abs(dy);
        const penZ = hz + oz - Math.abs(dz);
        if (penX > eps && penY > eps && penZ > eps) {
          if (penY <= penX && penY <= penZ) pos.y += dy >= 0 ? penY : -penY;
          else if (penX <= penZ) pos.x += dx >= 0 ? penX : -penX;
          else pos.z += dz >= 0 ? penZ : -penZ;
          pushed = true;
        }
      } else {
        const push = computeObbSeparationVector(
          pos, candidateScale, candidateRotation,
          obs.position, obs.scale, obs.rotation ?? ZERO_ROT, eps
        );
        if (push) {
          pos.x += push.x;
          pos.y += push.y;
          pos.z += push.z;
          pushed = true;
        }
      }
    }
    if (!pushed) break;
  }

  return {
    x: Number(pos.x.toFixed(3)),
    y: Number(pos.y.toFixed(3)),
    z: Number(pos.z.toFixed(3))
  };
}

/**
 * Resolves AABB/OBB overlap between a candidate part position and solid scene obstacles.
 * Automatically accelerates large scenes (>= 64 obstacles) via the persistent WASM broadphase.
 */
export function resolveCollisionSeparation(
  candidatePos: StudioVec3,
  candidateScale: StudioVec3,
  obstacles: StudioObject[],
  candidateRotation: StudioVec3 = ZERO_ROT
): StudioVec3 {
  const activeObstacles = filterDragObstaclesWasm(candidatePos, candidateScale, obstacles, candidateRotation);
  return resolveCollisionSeparationTs(candidatePos, candidateScale, activeObstacles, candidateRotation);
}

function collectDescendantIds(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  rootId: string
): Set<string> {
  const excluded = new Set<string>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const entry of entries.values()) {
      if (entry.data.parentId && excluded.has(entry.data.parentId) && !excluded.has(entry.data.id)) {
        excluded.add(entry.data.id);
        grew = true;
      }
    }
  }
  return excluded;
}

/**
 * Computes initial pointer-to-part offset (`entryPos - hitPoint`) so sliding a grabbed part
 * across a surface preserves the grab point under the cursor instead of snapping its center.
 */
export function computeDirectDragGrabOffset(params: {
  camera: THREE.Camera | null;
  canvas: HTMLCanvasElement;
  mesh: THREE.Object3D;
  entryPos: StudioVec3;
  clientX: number;
  clientY: number;
}): StudioVec3 {
  const { camera, canvas, mesh, entryPos, clientX, clientY } = params;
  if (!camera) return { x: 0, y: 0, z: 0 };
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0, z: 0 };

  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  mesh.updateMatrixWorld(true);
  const hits = raycaster.intersectObject(mesh, true);
  if (hits.length === 0) return { x: 0, y: 0, z: 0 };
  const p = hits[0].point;
  return { x: entryPos.x - p.x, y: entryPos.y - p.y, z: entryPos.z - p.z };
}

/**
 * Raycasts from pointer into other workspace meshes (or y=0 plane) and returns
 * a world position flush against the hit surface normal, preserving tangent grabOffset.
 */
export function raycastSurfaceDragPosition(params: {
  camera: THREE.Camera;
  canvas: HTMLCanvasElement;
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>;
  clientX: number;
  clientY: number;
  dragged: StudioObject;
  snapStep: number | null;
  collisionsEnabled: boolean;
  grabOffset?: StudioVec3;
}): StudioVec3 | null {
  const { camera, canvas, entries, clientX, clientY, dragged, snapStep, collisionsEnabled, grabOffset } = params;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);

  const excluded = collectDescendantIds(entries, dragged.id);
  const targets: THREE.Object3D[] = [];
  const obstacles: StudioObject[] = [];
  for (const entry of entries.values()) {
    if (excluded.has(entry.data.id)) continue;
    if ((entry.data.serviceId ?? 'workspace') !== 'workspace') continue;
    if (NON_SOLID_TYPES.has(entry.data.type)) continue;
    targets.push(entry.mesh);
    if (entry.data.type !== 'terrain') obstacles.push(entry.data);
  }

  let hitPoint: THREE.Vector3 | null = null;
  const hitNormal = new THREE.Vector3(0, 1, 0);

  const hits = raycaster.intersectObjects(targets, true).filter(
    (h) => !h.object.userData?.studioHelper && !h.object.name.startsWith('__mochi_')
  );
  if (hits.length > 0) {
    hitPoint = hits[0].point.clone();
    if (hits[0].face) {
      const normalMat = new THREE.Matrix3().getNormalMatrix(hits[0].object.matrixWorld);
      hitNormal.copy(hits[0].face.normal).applyMatrix3(normalMat).normalize();
    }
  } else {
    const planePt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(GROUND_PLANE, planePt)) {
      hitPoint = planePt;
    }
  }

  if (!hitPoint) return null;

  let tangentX = 0;
  let tangentY = 0;
  let tangentZ = 0;
  if (grabOffset) {
    const dotN = grabOffset.x * hitNormal.x + grabOffset.y * hitNormal.y + grabOffset.z * hitNormal.z;
    tangentX = grabOffset.x - hitNormal.x * dotN;
    tangentY = grabOffset.y - hitNormal.y * dotN;
    tangentZ = grabOffset.z - hitNormal.z * dotN;
  }

  const extent = orientedHalfExtentAlongNormal(dragged.scale, dragged.rotation, hitNormal);
  let pos: StudioVec3 = {
    x: hitPoint.x + tangentX + hitNormal.x * extent,
    y: hitPoint.y + tangentY + hitNormal.y * extent,
    z: hitPoint.z + tangentZ + hitNormal.z * extent
  };

  if (snapStep && snapStep > 0) {
    if (Math.abs(hitNormal.x) < 0.9) pos.x = Math.round(pos.x / snapStep) * snapStep;
    if (Math.abs(hitNormal.y) < 0.9) pos.y = Math.round(pos.y / snapStep) * snapStep;
    if (Math.abs(hitNormal.z) < 0.9) pos.z = Math.round(pos.z / snapStep) * snapStep;
  }

  if (collisionsEnabled) {
    pos = resolveCollisionSeparation(pos, dragged.scale, obstacles, dragged.rotation);
  }

  return {
    x: Number(pos.x.toFixed(3)),
    y: Number(pos.y.toFixed(3)),
    z: Number(pos.z.toFixed(3))
  };
}
