// 15-axis Separating Axis Theorem (SAT) OBB collision solver and oriented AABB bounds.
// Routes OBB SAT narrowphase through the Rust WASM kernel (`test_obb_obb`, +0 B WASM)
// with a zero-allocation pure TypeScript fallback and parity reference.

import { IDENTITY_MATRIX, rotationMatrix } from '../physics/oriented';
import { getWasmKernel } from '../physics/wasmPhysics';
import { testObbObbWasm } from '../physics/wasmSolver';
import type { StudioVec3 } from './types';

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

  const m = rotationMatrix(rotation);
  return {
    x: Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz,
    y: Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz,
    z: Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz
  };
}

/** Pure TypeScript 15-axis SAT OBB separation reference (fallback & parity oracle). */
export function computeObbSeparationVectorTs(
  posA: StudioVec3,
  scaleA: StudioVec3,
  rotA: StudioVec3,
  posB: StudioVec3,
  scaleB: StudioVec3,
  rotB: StudioVec3,
  eps = 0.002
): StudioVec3 | null {
  const mA = isNearZeroRotation(rotA) ? IDENTITY_MATRIX : rotationMatrix(rotA);
  const mB = isNearZeroRotation(rotB) ? IDENTITY_MATRIX : rotationMatrix(rotB);
  const hAx = Math.abs(scaleA.x) * 0.5;
  const hAy = Math.abs(scaleA.y) * 0.5;
  const hAz = Math.abs(scaleA.z) * 0.5;
  const hBx = Math.abs(scaleB.x) * 0.5;
  const hBy = Math.abs(scaleB.y) * 0.5;
  const hBz = Math.abs(scaleB.z) * 0.5;
  const dx = posA.x - posB.x;
  const dy = posA.y - posB.y;
  const dz = posA.z - posB.z;

  let minPen = Infinity;
  let bestX = 0;
  let bestY = 0;
  let bestZ = 0;

  const testAxis = (ax: number, ay: number, az: number): boolean => {
    const lenSq = ax * ax + ay * ay + az * az;
    if (lenSq <= 1e-6) return true;
    const inv = 1 / Math.sqrt(lenSq);
    const nx = ax * inv;
    const ny = ay * inv;
    const nz = az * inv;

    const rA =
      hAx * Math.abs(nx * mA[0] + ny * mA[3] + nz * mA[6]) +
      hAy * Math.abs(nx * mA[1] + ny * mA[4] + nz * mA[7]) +
      hAz * Math.abs(nx * mA[2] + ny * mA[5] + nz * mA[8]);
    const rB =
      hBx * Math.abs(nx * mB[0] + ny * mB[3] + nz * mB[6]) +
      hBy * Math.abs(nx * mB[1] + ny * mB[4] + nz * mB[7]) +
      hBz * Math.abs(nx * mB[2] + ny * mB[5] + nz * mB[8]);
    const dist = nx * dx + ny * dy + nz * dz;
    const pen = rA + rB - Math.abs(dist);
    if (pen <= eps) return false;
    if (pen < minPen) {
      minPen = pen;
      const sign = dist >= 0 ? 1 : -1;
      bestX = nx * sign;
      bestY = ny * sign;
      bestZ = nz * sign;
    }
    return true;
  };

  for (let i = 0; i < 3; i++) {
    if (!testAxis(mA[i], mA[3 + i], mA[6 + i])) return null;
  }
  for (let i = 0; i < 3; i++) {
    if (!testAxis(mB[i], mB[3 + i], mB[6 + i])) return null;
  }
  for (let i = 0; i < 3; i++) {
    const ux = mA[i], uy = mA[3 + i], uz = mA[6 + i];
    for (let j = 0; j < 3; j++) {
      const vx = mB[j], vy = mB[3 + j], vz = mB[6 + j];
      if (!testAxis(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)) return null;
    }
  }

  if (!Number.isFinite(minPen)) return null;
  return { x: bestX * minPen, y: bestY * minPen, z: bestZ * minPen };
}

/**
 * Rust WASM `test_obb_obb` wrapper for parity verification. Measured in `docs/KERNEL_AUDIT.md`:
 * single-pair packing costs ~1.54 us vs ~0.92 us for zero-allocation inline TS, so single-pair
 * calls stay inline TS while bulk O(n) spatial queries route to Rust WASM (`bp_*`).
 */
export function computeObbSeparationVectorWasm(
  posA: StudioVec3,
  scaleA: StudioVec3,
  rotA: StudioVec3,
  posB: StudioVec3,
  scaleB: StudioVec3,
  rotB: StudioVec3,
  eps = 0.002
): StudioVec3 | null {
  if (!getWasmKernel()) return null;
  const rotMatA = isNearZeroRotation(rotA) ? IDENTITY_MATRIX : rotationMatrix(rotA);
  const rotMatB = isNearZeroRotation(rotB) ? IDENTITY_MATRIX : rotationMatrix(rotB);
  const hit = testObbObbWasm(
    posA,
    { x: Math.abs(scaleA.x) * 0.5, y: Math.abs(scaleA.y) * 0.5, z: Math.abs(scaleA.z) * 0.5 },
    rotMatA,
    posB,
    { x: Math.abs(scaleB.x) * 0.5, y: Math.abs(scaleB.y) * 0.5, z: Math.abs(scaleB.z) * 0.5 },
    rotMatB
  );
  if (!hit || hit.depth <= eps) return null;
  // `test_obb_obb` normal points A -> B; push A out of B along `-normal * depth`.
  return {
    x: -hit.normal.x * hit.depth,
    y: -hit.normal.y * hit.depth,
    z: -hit.normal.z * hit.depth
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
  return computeObbSeparationVectorTs(posA, scaleA, rotA, posB, scaleB, rotB, eps);
}
