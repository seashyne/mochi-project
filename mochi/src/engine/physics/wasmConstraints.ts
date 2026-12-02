// Zero-copy WASM kernel bridge for batched physics constraint solving
// (weld, hinge, spring, rope, rod). Only packs bodies participating in active joints.

import type { ConstraintKind } from '../studio/advancedTypes';
import type { RigidBody } from './body';
import { resolveConstraintBody, type PhysicsConstraint } from './constraints';
import { getWasmKernel } from './wasmPhysics';

const KIND_TO_CODE: Record<ConstraintKind, number> = {
  weld: 0,
  hinge: 1,
  spring: 2,
  rope: 3,
  rod: 4
};

// Reusable staging buffers to avoid per-call JS array/Map allocations.
const activeList: PhysicsConstraint[] = [];
const pairIdxA: number[] = [];
const pairIdxB: number[] = [];
const packedBodies: RigidBody[] = [];
const bodyIndex = new Map<RigidBody, number>();

/**
 * Solves `constraints` in a single Rust/WASM call over scratch memory.
 * Returns false when WASM is unavailable so `ConstraintSolver` runs its TS fallback.
 */
export function solveConstraintsWasm(
  constraints: PhysicsConstraint[],
  bodies: Map<string, RigidBody>,
  iterations = 1
): boolean {
  const kernel = getWasmKernel();
  if (!kernel?.solve_constraints || constraints.length === 0 || iterations <= 0) {
    return false;
  }

  activeList.length = 0;
  pairIdxA.length = 0;
  pairIdxB.length = 0;
  packedBodies.length = 0;
  bodyIndex.clear();

  const register = (b: RigidBody): number => {
    const existing = bodyIndex.get(b);
    if (existing !== undefined) return existing;
    const idx = packedBodies.length;
    packedBodies.push(b);
    bodyIndex.set(b, idx);
    return idx;
  };

  for (let i = 0; i < constraints.length; i += 1) {
    const c = constraints[i];
    const a = resolveConstraintBody(bodies, c.bodyAId);
    const b = resolveConstraintBody(bodies, c.bodyBId);
    if (!a || !b || a === b) continue;
    if (a.invMass + b.invMass <= 0) continue;
    activeList.push(c);
    pairIdxA.push(register(a));
    pairIdxB.push(register(b));
  }

  const cCount = activeList.length;
  const bCount = packedBodies.length;
  if (cCount === 0 || bCount === 0) return true;

  kernel.scratch_reset();
  const posPtr = kernel.scratch_alloc(bCount * 3 * 4, 4);
  const velPtr = kernel.scratch_alloc(bCount * 3 * 4, 4);
  const invMassPtr = kernel.scratch_alloc(bCount * 4, 4);
  const isDynPtr = kernel.scratch_alloc(bCount, 4);
  const pairsPtr = kernel.scratch_alloc(cCount * 2 * 4, 4);
  const kindsPtr = kernel.scratch_alloc(cCount, 4);
  const paramsPtr = kernel.scratch_alloc(cCount * 3 * 4, 4);
  const axesPtr = kernel.scratch_alloc(cCount * 3 * 4, 4);
  const anchorsPtr = kernel.scratch_alloc(cCount * 4 * 4, 4);

  const mem = kernel.memory.buffer;
  const pos = new Float32Array(mem, posPtr, bCount * 3);
  const vel = new Float32Array(mem, velPtr, bCount * 3);
  const invMass = new Float32Array(mem, invMassPtr, bCount);
  const isDyn = new Uint8Array(mem, isDynPtr, bCount);
  const pairs = new Uint32Array(mem, pairsPtr, cCount * 2);
  const kinds = new Uint8Array(mem, kindsPtr, cCount);
  const params = new Float32Array(mem, paramsPtr, cCount * 3);
  const axes = new Float32Array(mem, axesPtr, cCount * 3);
  const anchors = new Float32Array(mem, anchorsPtr, cCount * 4);

  for (let i = 0; i < bCount; i += 1) {
    const b = packedBodies[i];
    const o = i * 3;
    pos[o] = b.position.x;
    pos[o + 1] = b.position.y;
    pos[o + 2] = b.position.z;
    vel[o] = b.velocity.x;
    vel[o + 1] = b.velocity.y;
    vel[o + 2] = b.velocity.z;
    invMass[i] = b.invMass;
    isDyn[i] = b.type === 'dynamic' ? 1 : 0;
  }

  for (let c = 0; c < cCount; c += 1) {
    const item = activeList[c];
    pairs[c * 2] = pairIdxA[c];
    pairs[c * 2 + 1] = pairIdxB[c];
    kinds[c] = KIND_TO_CODE[item.kind] ?? 4;
    const p = c * 3;
    params[p] = item.stiffness;
    params[p + 1] = item.damping;
    params[p + 2] = item.restLength;
    axes[p] = item.axis.x;
    axes[p + 1] = item.axis.y;
    axes[p + 2] = item.axis.z;
    const a = c * 4;
    if (item.anchor) {
      anchors[a] = item.anchor.x;
      anchors[a + 1] = item.anchor.y;
      anchors[a + 2] = item.anchor.z;
      anchors[a + 3] = 1;
    } else {
      anchors[a] = 0;
      anchors[a + 1] = 0;
      anchors[a + 2] = 0;
      anchors[a + 3] = 0;
    }
  }

  kernel.solve_constraints(
    posPtr, velPtr, invMassPtr, isDynPtr, bCount,
    pairsPtr, kindsPtr, paramsPtr, axesPtr, anchorsPtr,
    cCount, iterations
  );

  const afterMem = kernel.memory.buffer;
  const outPos = new Float32Array(afterMem, posPtr, bCount * 3);
  const outVel = new Float32Array(afterMem, velPtr, bCount * 3);
  const outAnchors = new Float32Array(afterMem, anchorsPtr, cCount * 4);

  for (let i = 0; i < bCount; i += 1) {
    const b = packedBodies[i];
    if (b.type !== 'dynamic') continue;
    const o = i * 3;
    b.position.x = outPos[o];
    b.position.y = outPos[o + 1];
    b.position.z = outPos[o + 2];
    b.velocity.x = outVel[o];
    b.velocity.y = outVel[o + 1];
    b.velocity.z = outVel[o + 2];
    b.updateAABB();
  }

  for (let c = 0; c < cCount; c += 1) {
    const item = activeList[c];
    if (!item.anchor && outAnchors[c * 4 + 3] !== 0) {
      item.anchor = {
        x: outAnchors[c * 4],
        y: outAnchors[c * 4 + 1],
        z: outAnchors[c * 4 + 2]
      };
    }
  }

  return true;
}
