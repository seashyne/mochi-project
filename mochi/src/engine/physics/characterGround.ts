import type { PhysicsVec3 } from './types';
import type { PhysicsWorld } from './world';
import type { RigidBody } from './body';

const DOWN: PhysicsVec3 = { x: 0, y: -1, z: 0 };
export const GROUND_SKIN = 0.05;
export const CONTACT_EPSILON = 1e-4;
const PROBE_SPREAD = 0.6;

/** Highest walkable surface under the five probe points, or null. */
export function probeCharacterGround(
  world: PhysicsWorld, body: RigidBody, halfHeight: number, radius: number,
  reach: number, minNormalY: number
): { bodyId: string | null; distance: number } | null {
  const pos = body.position;
  const originY = pos.y - halfHeight + GROUND_SKIN;
  const spread = radius * PROBE_SPREAD;
  const maxDist = GROUND_SKIN + reach + CONTACT_EPSILON;
  const rays = [
    { origin: { x: pos.x, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
    { origin: { x: pos.x + spread, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
    { origin: { x: pos.x - spread, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
    { origin: { x: pos.x, y: originY, z: pos.z + spread }, direction: DOWN, maxDistance: maxDist },
    { origin: { x: pos.x, y: originY, z: pos.z - spread }, direction: DOWN, maxDistance: maxDist }
  ];

  const hits = world.raycastBatch(rays, { ignoreBodyId: body.id, ignorePassThrough: true });
  let best: { bodyId: string | null; distance: number } | null = null;
  for (const hit of hits) {
    if (!hit.hit || hit.bodyId === body.id) continue;
    if (hit.normal.y < minNormalY) continue;
    if (!best || hit.distance < best.distance) {
      best = { bodyId: hit.bodyId, distance: hit.distance };
    }
  }
  return best;
}
