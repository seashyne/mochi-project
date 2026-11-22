// WASM bridge for 15-axis Separating Axis Theorem (SAT) OBB narrowphase and
// batched iterative contact velocity impulse solving.

import type { RigidBody } from './body';
import { Vec3Math } from './math';
import type { ObbHit } from './oriented';
import type { CollisionManifold, PhysicsVec3 } from './types';
import { getWasmKernel } from './wasmPhysics';

export function resolveVelocityContactTs(
  m: CollisionManifold,
  allowRestitution: boolean,
  restitutionThreshold: number
): void {
  const a = m.bodyA as RigidBody;
  const b = m.bodyB as RigidBody;

  const totalInvMass = a.invMass + b.invMass;
  if (totalInvMass <= 0) return;

  const rv = Vec3Math.subtract(b.velocity, a.velocity);
  const velAlongNormal = Vec3Math.dot(rv, m.normal);
  if (velAlongNormal >= 0) return;

  const e = allowRestitution && -velAlongNormal > restitutionThreshold
    ? Math.min(a.material.restitution, b.material.restitution)
    : 0;
  const impulseMag = (-(1 + e) * velAlongNormal) / totalInvMass;
  const impulse = Vec3Math.scale(m.normal, impulseMag);

  if (a.type === 'dynamic') {
    a.velocity.x -= impulse.x * a.invMass;
    a.velocity.y -= impulse.y * a.invMass;
    a.velocity.z -= impulse.z * a.invMass;
  }
  if (b.type === 'dynamic') {
    b.velocity.x += impulse.x * b.invMass;
    b.velocity.y += impulse.y * b.invMass;
    b.velocity.z += impulse.z * b.invMass;
  }

  const tangent = Vec3Math.subtract(rv, Vec3Math.scale(m.normal, velAlongNormal));
  const tangentLen = Vec3Math.length(tangent);
  if (tangentLen <= 1e-4) return;

  const tangentDir = Vec3Math.scale(tangent, 1 / tangentLen);
  const frictionCoeff = Math.sqrt(a.material.friction * b.material.friction);
  const frictionImpulseMag = Math.min(frictionCoeff * impulseMag, tangentLen / totalInvMass);
  const frictionImpulse = Vec3Math.scale(tangentDir, frictionImpulseMag);

  if (a.type === 'dynamic') {
    a.velocity.x += frictionImpulse.x * a.invMass;
    a.velocity.y += frictionImpulse.y * a.invMass;
    a.velocity.z += frictionImpulse.z * a.invMass;
  }
  if (b.type === 'dynamic') {
    b.velocity.x -= frictionImpulse.x * b.invMass;
    b.velocity.y -= frictionImpulse.y * b.invMass;
    b.velocity.z -= frictionImpulse.z * b.invMass;
  }
}

export function testObbObbWasm(
  centerA: PhysicsVec3,
  halfA: PhysicsVec3,
  rotA: number[],
  centerB: PhysicsVec3,
  halfB: PhysicsVec3,
  rotB: number[]
): ObbHit | null {
  const kernel = getWasmKernel();
  if (!kernel) return null;

  kernel.scratch_reset();
  const aPtr = kernel.scratch_alloc(15 * 8, 8);
  const bPtr = kernel.scratch_alloc(15 * 8, 8);
  const outPtr = kernel.scratch_alloc(7 * 8, 8);

  const mem = kernel.memory.buffer;
  const a = new Float64Array(mem, aPtr, 15);
  const b = new Float64Array(mem, bPtr, 15);

  a[0] = centerA.x; a[1] = centerA.y; a[2] = centerA.z;
  a[3] = halfA.x; a[4] = halfA.y; a[5] = halfA.z;
  for (let i = 0; i < 9; i++) a[6 + i] = rotA[i];

  b[0] = centerB.x; b[1] = centerB.y; b[2] = centerB.z;
  b[3] = halfB.x; b[4] = halfB.y; b[5] = halfB.z;
  for (let i = 0; i < 9; i++) b[6 + i] = rotB[i];

  const hit = kernel.test_obb_obb(aPtr, bPtr, outPtr);
  if (hit === 0) return null;

  const out = new Float64Array(kernel.memory.buffer, outPtr, 7);
  return {
    normal: { x: out[0], y: out[1], z: out[2] },
    depth: out[3],
    point: { x: out[4], y: out[5], z: out[6] }
  };
}

/**
 * Solves `velIterations` passes of contact velocity impulses across `manifolds`
 * in a single WASM call. Only bodies participating in at least one manifold are
 * packed, keeping the transfer proportional to active contacts rather than world size.
 */
export function solveVelocityContactsWasm(
  manifolds: CollisionManifold[],
  velIterations: number,
  restitutionThreshold: number
): boolean {
  const kernel = getWasmKernel();
  if (!kernel || manifolds.length === 0 || velIterations <= 0) return false;

  const bodies: RigidBody[] = [];
  const bodyIndex = new Map<RigidBody, number>();
  const register = (b: RigidBody): number => {
    const existing = bodyIndex.get(b);
    if (existing !== undefined) return existing;
    const idx = bodies.length;
    bodies.push(b);
    bodyIndex.set(b, idx);
    return idx;
  };

  const mCount = manifolds.length;
  for (let m = 0; m < mCount; m++) {
    register(manifolds[m].bodyA as RigidBody);
    register(manifolds[m].bodyB as RigidBody);
  }

  const bCount = bodies.length;
  kernel.scratch_reset();
  const velPtr = kernel.scratch_alloc(bCount * 3 * 4, 4);
  const propsPtr = kernel.scratch_alloc(bCount * 3 * 4, 4);
  const dynPtr = kernel.scratch_alloc(bCount, 4);
  const pairsPtr = kernel.scratch_alloc(mCount * 2 * 4, 4);
  const normPtr = kernel.scratch_alloc(mCount * 3 * 4, 4);

  const mem = kernel.memory.buffer;
  const vel = new Float32Array(mem, velPtr, bCount * 3);
  const props = new Float32Array(mem, propsPtr, bCount * 3);
  const dyn = new Uint8Array(mem, dynPtr, bCount);
  const pairs = new Uint32Array(mem, pairsPtr, mCount * 2);
  const norm = new Float32Array(mem, normPtr, mCount * 3);

  for (let i = 0; i < bCount; i++) {
    const b = bodies[i];
    const o = i * 3;
    vel[o] = b.velocity.x;
    vel[o + 1] = b.velocity.y;
    vel[o + 2] = b.velocity.z;
    props[o] = b.invMass;
    props[o + 1] = b.material.restitution;
    props[o + 2] = b.material.friction;
    dyn[i] = b.type === 'dynamic' ? 1 : 0;
  }

  for (let m = 0; m < mCount; m++) {
    const man = manifolds[m];
    pairs[m * 2] = bodyIndex.get(man.bodyA as RigidBody)!;
    pairs[m * 2 + 1] = bodyIndex.get(man.bodyB as RigidBody)!;
    const no = m * 3;
    norm[no] = man.normal.x;
    norm[no + 1] = man.normal.y;
    norm[no + 2] = man.normal.z;
  }

  kernel.solve_velocity_contacts(
    velPtr, propsPtr, dynPtr, bCount,
    pairsPtr, normPtr, mCount,
    velIterations, restitutionThreshold
  );

  const outVel = new Float32Array(kernel.memory.buffer, velPtr, bCount * 3);
  for (let i = 0; i < bCount; i++) {
    const b = bodies[i];
    if (b.type !== 'dynamic') continue;
    const o = i * 3;
    b.velocity.x = outVel[o];
    b.velocity.y = outVel[o + 1];
    b.velocity.z = outVel[o + 2];
  }
  return true;
}
