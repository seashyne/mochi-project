// Pure buffer encoding/decoding helpers for the persistent Rust WASM spatial index.

import type { RigidBody } from './body';
import { IDENTITY_MATRIX } from './oriented';
import type { AABB, PhysicsVec3, RaycastHit } from './types';

export interface BatchRayQuery {
  origin: PhysicsVec3;
  direction: PhysicsVec3;
  maxDistance: number;
}

export const FLAG_DYNAMIC = 1 << 0;
export const FLAG_TRIGGER = 1 << 1;
export const FLAG_CAN_QUERY = 1 << 2;

const SHAPE_AABB = 0 << 3;
const SHAPE_SPHERE = 1 << 3;
const SHAPE_OBB = 2 << 3;
const SHAPE_CYLINDER = 3 << 3;

export const FILTER_INCLUDE_TRIGGERS = 1 << 0;
export const FILTER_RESPECT_CAN_QUERY = 1 << 1;
export const FILTER_HAS_EXCLUDE = 1 << 2;
export const FILTER_HAS_INCLUDE = 1 << 3;

export const U32_MAX = 0xffffffff;

export function encodeBodyFlags(body: RigidBody): number {
  let f = 0;
  if (body.type === 'dynamic') f |= FLAG_DYNAMIC;
  if (body.isTrigger) f |= FLAG_TRIGGER;
  if (body.canQuery !== false) f |= FLAG_CAN_QUERY;
  if (body.shape.type === 'box') f |= body.isOriented ? SHAPE_OBB : SHAPE_AABB;
  else if (body.shape.type === 'sphere') f |= SHAPE_SPHERE;
  else if (body.shape.type === 'cylinder') f |= SHAPE_CYLINDER;
  return f;
}

export function writeBodyAabb(out: Float32Array, offset: number, aabb: AABB): void {
  out[offset] = aabb.min.x;
  out[offset + 1] = aabb.min.y;
  out[offset + 2] = aabb.min.z;
  out[offset + 3] = aabb.max.x;
  out[offset + 4] = aabb.max.y;
  out[offset + 5] = aabb.max.z;
}

export function writeBodyShape(out: Float32Array, offset: number, body: RigidBody): void {
  if (body.shape.type === 'sphere') {
    out[offset] = body.position.x;
    out[offset + 1] = body.position.y;
    out[offset + 2] = body.position.z;
    out[offset + 3] = body.shape.radius;
    return;
  }
  if (body.shape.type === 'box' && body.isOriented) {
    const h = body.shape.halfExtents;
    const m = body.getRotationMatrix() ?? IDENTITY_MATRIX;
    out[offset] = body.position.x;
    out[offset + 1] = body.position.y;
    out[offset + 2] = body.position.z;
    out[offset + 3] = h.x;
    out[offset + 4] = h.y;
    out[offset + 5] = h.z;
    for (let k = 0; k < 9; k++) out[offset + 6 + k] = m[k];
    return;
  }
  if (body.shape.type === 'cylinder') {
    const m = body.getRotationMatrix() ?? IDENTITY_MATRIX;
    out[offset] = body.position.x;
    out[offset + 1] = body.position.y;
    out[offset + 2] = body.position.z;
    out[offset + 3] = body.shape.radius;
    out[offset + 4] = body.shape.halfHeight;
    out[offset + 5] = body.shape.radiusZ ?? body.shape.radius;
    for (let k = 0; k < 9; k++) out[offset + 6 + k] = m[k];
  }
}

export function writeRayQueries(out: Float32Array, rays: BatchRayQuery[]): void {
  for (let r = 0; r < rays.length; r++) {
    const q = rays[r];
    const b = r * 7;
    out[b] = q.origin.x;
    out[b + 1] = q.origin.y;
    out[b + 2] = q.origin.z;
    out[b + 3] = q.direction.x;
    out[b + 4] = q.direction.y;
    out[b + 5] = q.direction.z;
    out[b + 6] = q.maxDistance;
  }
}

export function unpackBatchRaycastHits(
  bodies: RigidBody[],
  rays: BatchRayQuery[],
  hitIndices: Int32Array,
  hitData: Float32Array
): RaycastHit[] {
  const n = bodies.length;
  const results: RaycastHit[] = new Array(rays.length);
  for (let r = 0; r < rays.length; r++) {
    const q = rays[r];
    const idx = hitIndices[r];
    if (idx < 0 || idx >= n) {
      results[r] = {
        hit: false,
        point: { x: 0, y: 0, z: 0 },
        normal: { x: 0, y: 1, z: 0 },
        distance: q.maxDistance,
        bodyId: null
      };
      continue;
    }
    const dist = hitData[r * 4];
    const dLen = Math.hypot(q.direction.x, q.direction.y, q.direction.z) || 1;
    const s = dist / dLen;
    results[r] = {
      hit: true,
      point: {
        x: q.origin.x + q.direction.x * s,
        y: q.origin.y + q.direction.y * s,
        z: q.origin.z + q.direction.z * s
      },
      normal: { x: hitData[r * 4 + 1], y: hitData[r * 4 + 2], z: hitData[r * 4 + 3] },
      distance: dist,
      bodyId: bodies[idx].id
    };
  }
  return results;
}
