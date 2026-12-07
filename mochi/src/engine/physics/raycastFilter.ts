// Raycast filtering rules and pure TypeScript query fallback for PhysicsWorld.
// Extracted so world.ts stays under the 300-line ceiling while supporting
// canQuery, exclude/include sets, batched queries, and Rust WASM acceleration.

import type { RigidBody } from './body';
import { CollisionDetector } from './collision';
import type { SpatialHash } from './spatialHash';
import type { PhysicsVec3, RaycastHit } from './types';
import type { BatchRayQuery } from './wasmBroadphase';

export interface RaycastOptions {
  /** Body that must be ignored (typically the caster itself). */
  ignoreBodyId?: string | null;
  /** When true, trigger volumes are included in the query. Default false. */
  includeTriggers?: boolean;
  /** Explicit set of body ids excluded from hits (RaycastFilterType.Exclude). */
  excludeBodyIds?: ReadonlySet<string> | null;
  /** When present, only bodies in this set can be hit (RaycastFilterType.Include). */
  includeBodyIds?: ReadonlySet<string> | null;
  /** When true (default), bodies with canQuery === false are skipped. */
  respectCanQuery?: boolean;
  /** When true, pass-through bodies (`isPassThrough`) are excluded from hits. */
  ignorePassThrough?: boolean;
}

export function shouldHitBody(body: RigidBody, options?: RaycastOptions): boolean {
  if (!options) {
    return !body.isTrigger && body.canQuery !== false;
  }
  if (options.ignoreBodyId && body.id === options.ignoreBodyId) return false;
  if (options.respectCanQuery !== false && body.canQuery === false) return false;
  if (options.ignorePassThrough && body.isPassThrough) return false;
  if (body.isTrigger && options.includeTriggers !== true) return false;
  if (options.excludeBodyIds && options.excludeBodyIds.has(body.id)) return false;
  if (options.includeBodyIds && !options.includeBodyIds.has(body.id)) return false;
  return true;
}

export function raycastSingleTs(
  broadphase: SpatialHash,
  bodiesList: RigidBody[],
  origin: PhysicsVec3,
  direction: PhysicsVec3,
  maxDistance: number,
  options?: RaycastOptions
): RaycastHit {
  let closestHit: RaycastHit = {
    hit: false,
    point: { x: 0, y: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    distance: maxDistance,
    bodyId: null
  };

  if (!broadphase.isFresh(bodiesList)) broadphase.rebuild(bodiesList);

  for (const body of broadphase.queryRay(origin, direction, maxDistance)) {
    if (!shouldHitBody(body, options)) continue;

    const hit = CollisionDetector.raycastBody(origin, direction, body, maxDistance);
    if (hit.hit && hit.distance < closestHit.distance) {
      closestHit = hit;
    }
  }
  return closestHit;
}

export function raycastBatchTs(
  broadphase: SpatialHash,
  bodiesList: RigidBody[],
  rays: BatchRayQuery[],
  options?: RaycastOptions
): RaycastHit[] {
  if (rays.length === 0) return [];
  if (!broadphase.isFresh(bodiesList)) broadphase.rebuild(bodiesList);
  const out: RaycastHit[] = new Array(rays.length);
  for (let i = 0; i < rays.length; i++) {
    const q = rays[i];
    out[i] = raycastSingleTs(broadphase, bodiesList, q.origin, q.direction, q.maxDistance, options);
  }
  return out;
}
