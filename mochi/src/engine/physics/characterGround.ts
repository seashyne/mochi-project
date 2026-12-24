import type { PhysicsVec3 } from './types';
import type { PhysicsWorld } from './world';
import type { RigidBody } from './body';
import { Vec3Math } from './math';
import { rotateInverse } from './oriented';

const DOWN: PhysicsVec3 = { x: 0, y: -1, z: 0 };
export const GROUND_SKIN = 0.05;
export const CONTACT_EPSILON = 1e-4;
const PROBE_SPREAD = 0.6;

/** Vertical travel for a sphere to touch the finite top or rim of a level box. */
function sphereDropToBox(body: RigidBody, radius: number, box: RigidBody, minNormalY: number): number {
  if (box.shape.type !== 'box') return Infinity;
  const delta = Vec3Math.subtract(body.position, box.position);
  const basis = box.getRotationMatrix();
  const local = basis ? rotateInverse(basis, delta) : delta;
  const half = box.shape.halfExtents;
  const dx = Math.max(0, Math.abs(local.x) - half.x);
  const dz = Math.max(0, Math.abs(local.z) - half.z);
  const heightSquared = radius * radius - dx * dx - dz * dz;
  if (heightSquared <= 0) return Infinity;
  const height = Math.sqrt(heightSquared);
  return height < radius * minNormalY ? Infinity : local.y - half.y - height;
}

/** Highest walkable surface under the five probe points, or null. */
export function probeCharacterGround(
  world: PhysicsWorld, body: RigidBody, halfHeight: number, radius: number,
  reach: number, minNormalY: number
): { bodyId: string; drop: number } | null {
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
  let best: { bodyId: string; drop: number } | null = null;
  const sphereRadius = body.shape.type === 'sphere' ? body.shape.radius : 0;
  const edgeRise = sphereRadius - Math.sqrt(Math.max(0, sphereRadius ** 2 - spread ** 2));
  let testedBox: string | undefined;
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    if (!hit.hit || !hit.bodyId || hit.bodyId === body.id || hit.normal.y < minNormalY) continue;
    if (hit.bodyId === testedBox) continue;
    let drop = hit.distance - GROUND_SKIN + (i ? edgeRise : 0);
    if (sphereRadius > 0) {
      const ground = world.getBody(hit.bodyId);
      if (ground?.shape.type === 'box' && !ground.surface && ground.rotation.x === 0 && ground.rotation.z === 0) {
        testedBox = hit.bodyId;
        drop = sphereDropToBox(body, sphereRadius, ground, minNormalY);
      }
    }
    if (drop > reach + CONTACT_EPSILON) continue;
    if (!best || drop < best.drop) best = { bodyId: hit.bodyId, drop };
  }
  return best;
}
