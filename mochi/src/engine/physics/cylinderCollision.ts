// Exact narrowphase collision & raycast routines for upright and oriented (circular or elliptical) cylinders.
// Ensures Players (sphere collider), dynamic boxes, and ground/world raycasts hug the true curved cylinder edge.

import { CollisionManifold, CylinderShape, PhysicsVec3, RaycastHit } from './types';
import { RigidBody } from './body';
import { Vec3Math } from './math';
import { IDENTITY_MATRIX, rotate, rotateInverse } from './oriented';

function radiiOf(shape: CylinderShape): { rx: number; rz: number; hh: number } {
  const rx = Math.max(1e-4, shape.radius);
  const rz = Math.max(1e-4, shape.radiusZ ?? shape.radius);
  const hh = Math.max(1e-4, shape.halfHeight);
  return { rx, rz, hh };
}

/** Projects (px, pz) onto the filled XZ ellipse (rx, rz) and returns the closest boundary point + outward normal. */
function projectEllipseXZ(px: number, pz: number, rx: number, rz: number): {
  cx: number;
  cz: number;
  nx: number;
  nz: number;
  inside: boolean;
} {
  if (Math.abs(rx - rz) < 1e-5) {
    const len = Math.hypot(px, pz);
    if (len <= rx) {
      const nx = len > 1e-6 ? px / len : 1;
      const nz = len > 1e-6 ? pz / len : 0;
      return { cx: px, cz: pz, nx, nz, inside: true };
    }
    const nx = px / len;
    const nz = pz / len;
    return { cx: nx * rx, cz: nz * rx, nx, nz, inside: false };
  }

  const normSq = (px * px) / (rx * rx) + (pz * pz) / (rz * rz);
  if (normSq <= 1) {
    const gx = px / (rx * rx);
    const gz = pz / (rz * rz);
    const gl = Math.hypot(gx, gz);
    return { cx: px, cz: pz, nx: gl > 1e-6 ? gx / gl : 1, nz: gl > 1e-6 ? gz / gl : 0, inside: true };
  }

  // Exact closest point on ellipse via 6 Newton iterations on angle t in first quadrant.
  const ax = Math.abs(px);
  const az = Math.abs(pz);
  let t = Math.atan2(rx * az, rz * ax);
  for (let i = 0; i < 6; i++) {
    const ct = Math.cos(t);
    const st = Math.sin(t);
    const ex = rx * ct - ax;
    const ez = rz * st - az;
    const f = -rx * st * ex + rz * ct * ez;
    const df = -rx * ct * ex + rx * rx * st * st - rz * st * ez + rz * rz * ct * ct;
    if (Math.abs(df) < 1e-8) break;
    t = Math.max(0, Math.min(Math.PI / 2, t - f / df));
  }
  const cx = (px < 0 ? -1 : 1) * rx * Math.cos(t);
  const cz = (pz < 0 ? -1 : 1) * rz * Math.sin(t);
  const dx = px - cx;
  const dz = pz - cz;
  const dl = Math.hypot(dx, dz);
  if (dl > 1e-6) return { cx, cz, nx: dx / dl, nz: dz / dl, inside: false };
  const gx = cx / (rx * rx);
  const gz = cz / (rz * rz);
  const gl = Math.hypot(gx, gz);
  return { cx, cz, nx: gl > 1e-6 ? gx / gl : 1, nz: gl > 1e-6 ? gz / gl : 0, inside: false };
}

export function testSphereCylinder(
  sphere: RigidBody,
  cyl: RigidBody,
  inverted: boolean
): CollisionManifold | null {
  if (sphere.shape.type !== 'sphere' || cyl.shape.type !== 'cylinder') return null;

  const { rx, rz, hh } = radiiOf(cyl.shape);
  const sr = sphere.shape.radius;
  const rot = cyl.isOriented ? (cyl.getRotationMatrix() ?? IDENTITY_MATRIX) : null;
  const worldDiff = Vec3Math.subtract(sphere.position, cyl.position);
  const local = rot ? rotateInverse(rot, worldDiff) : worldDiff;

  const clampedY = Vec3Math.clamp(local.y, -hh, hh);
  const ell = projectEllipseXZ(local.x, local.z, rx, rz);

  const dx = local.x - ell.cx;
  const dy = local.y - clampedY;
  const dz = local.z - ell.cz;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq >= sr * sr) return null;

  let localNormal: PhysicsVec3;
  let depth: number;
  let localPoint: PhysicsVec3;

  if (distSq > 1e-10) {
    const dist = Math.sqrt(distSq);
    localNormal = { x: dx / dist, y: dy / dist, z: dz / dist };
    depth = sr - dist;
    localPoint = { x: ell.cx, y: clampedY, z: ell.cz };
  } else {
    // Sphere center is inside the cylinder: push out along the shortest axis (cap vs radial rim).
    const capPen = hh - Math.abs(local.y);
    const scaleNorm = Math.sqrt((local.x * local.x) / (rx * rx) + (local.z * local.z) / (rz * rz));
    const edgeX = scaleNorm > 1e-6 ? local.x / scaleNorm : rx;
    const edgeZ = scaleNorm > 1e-6 ? local.z / scaleNorm : 0;
    const radialPen = Math.hypot(edgeX - local.x, edgeZ - local.z);

    if (capPen <= radialPen) {
      const signY = local.y >= 0 ? 1 : -1;
      localNormal = { x: 0, y: signY, z: 0 };
      depth = sr + capPen;
      localPoint = { x: local.x, y: signY * hh, z: local.z };
    } else {
      localNormal = { x: ell.nx, y: 0, z: ell.nz };
      depth = sr + radialPen;
      localPoint = { x: edgeX, y: local.y, z: edgeZ };
    }
  }

  const normalFromCyl = rot ? rotate(rot, localNormal) : localNormal;
  const contactPoint = Vec3Math.add(cyl.position, rot ? rotate(rot, localPoint) : localPoint);

  return inverted
    ? { bodyA: cyl, bodyB: sphere, normal: normalFromCyl, depth, contactPoint }
    : { bodyA: sphere, bodyB: cyl, normal: Vec3Math.scale(normalFromCyl, -1), depth, contactPoint };
}

export function testBoxCylinder(
  box: RigidBody,
  cyl: RigidBody,
  inverted: boolean
): CollisionManifold | null {
  if (box.shape.type !== 'box' || cyl.shape.type !== 'cylinder') return null;

  const { rx, rz, hh } = radiiOf(cyl.shape);
  const hB = box.shape.halfExtents;
  const diff = Vec3Math.subtract(box.position, cyl.position);

  const overlapY = hh + hB.y - Math.abs(diff.y);
  if (overlapY <= 0) return null;

  // Closest point of box's XZ rectangle to cylinder center (0,0) in cylinder-centered coordinates.
  const nearX = Vec3Math.clamp(0, diff.x - hB.x, diff.x + hB.x);
  const nearZ = Vec3Math.clamp(0, diff.z - hB.z, diff.z + hB.z);
  const ell = projectEllipseXZ(nearX, nearZ, rx, rz);
  if (!ell.inside) return null;

  const edgeNorm = Math.sqrt((nearX * nearX) / (rx * rx) + (nearZ * nearZ) / (rz * rz));
  const rimX = edgeNorm > 1e-6 ? nearX / edgeNorm : (diff.x >= 0 ? rx : -rx);
  const rimZ = edgeNorm > 1e-6 ? nearZ / edgeNorm : 0;
  const radialOverlap = Math.hypot(rimX - nearX, rimZ - nearZ);

  let normalFromCyl: PhysicsVec3;
  let depth: number;
  if (overlapY <= radialOverlap) {
    depth = overlapY;
    normalFromCyl = { x: 0, y: diff.y >= 0 ? 1 : -1, z: 0 };
  } else {
    depth = radialOverlap;
    const len = Math.hypot(diff.x, diff.z);
    normalFromCyl = len > 1e-6 ? { x: diff.x / len, y: 0, z: diff.z / len } : { x: 1, y: 0, z: 0 };
  }
  const contactPoint = Vec3Math.add(cyl.position, { x: nearX, y: Vec3Math.clamp(diff.y, -hh, hh), z: nearZ });

  return inverted
    ? { bodyA: cyl, bodyB: box, normal: normalFromCyl, depth, contactPoint }
    : { bodyA: box, bodyB: cyl, normal: Vec3Math.scale(normalFromCyl, -1), depth, contactPoint };
}

export function testCylinderCylinder(a: RigidBody, b: RigidBody): CollisionManifold | null {
  if (a.shape.type !== 'cylinder' || b.shape.type !== 'cylinder') return null;

  const rA = radiiOf(a.shape);
  const rB = radiiOf(b.shape);
  const diff = Vec3Math.subtract(b.position, a.position);
  const overlapY = rA.hh + rB.hh - Math.abs(diff.y);
  if (overlapY <= 0) return null;

  const distXZ = Math.hypot(diff.x, diff.z);
  const ux = distXZ > 1e-6 ? diff.x / distXZ : 1;
  const uz = distXZ > 1e-6 ? diff.z / distXZ : 0;
  const radSum = Math.hypot(rA.rx * ux, rA.rz * uz) + Math.hypot(rB.rx * ux, rB.rz * uz);
  const overlapXZ = radSum - distXZ;
  if (overlapXZ <= 0) return null;

  if (overlapY <= overlapXZ) {
    const signY = diff.y >= 0 ? 1 : -1;
    return {
      bodyA: a,
      bodyB: b,
      normal: { x: 0, y: signY, z: 0 },
      depth: overlapY,
      contactPoint: { x: a.position.x + diff.x * 0.5, y: a.position.y + signY * rA.hh, z: a.position.z + diff.z * 0.5 }
    };
  }
  const nx = distXZ > 1e-6 ? diff.x / distXZ : 1;
  const nz = distXZ > 1e-6 ? diff.z / distXZ : 0;
  return {
    bodyA: a,
    bodyB: b,
    normal: { x: nx, y: 0, z: nz },
    depth: overlapXZ,
    contactPoint: { x: a.position.x + nx * rA.rx, y: a.position.y + diff.y * 0.5, z: a.position.z + nz * rA.rz }
  };
}

/** Exact ray intersection against an upright or rotated elliptical cylinder (caps + curved wall). */
export function raycastCylinder(
  origin: PhysicsVec3,
  dir: PhysicsVec3,
  cyl: RigidBody,
  maxDistance: number
): RaycastHit | null {
  if (cyl.shape.type !== 'cylinder') return null;
  const { rx, rz, hh } = radiiOf(cyl.shape);
  const rot = cyl.isOriented ? (cyl.getRotationMatrix() ?? IDENTITY_MATRIX) : null;
  const relO = Vec3Math.subtract(origin, cyl.position);
  const o = rot ? rotateInverse(rot, relO) : relO;
  const d = rot ? rotateInverse(rot, dir) : dir;

  let bestT = Infinity;
  let bestNormal: PhysicsVec3 | null = null;

  // Curved side wall: (o.x + t*d.x)^2 / rx^2 + (o.z + t*d.z)^2 / rz^2 = 1
  const invRx2 = 1 / (rx * rx);
  const invRz2 = 1 / (rz * rz);
  const A = d.x * d.x * invRx2 + d.z * d.z * invRz2;
  const B = 2 * (o.x * d.x * invRx2 + o.z * d.z * invRz2);
  const C = o.x * o.x * invRx2 + o.z * o.z * invRz2 - 1;
  if (A > 1e-10) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const sqrtD = Math.sqrt(disc);
      for (const t of [(-B - sqrtD) / (2 * A), (-B + sqrtD) / (2 * A)]) {
        if (t < 0 || t > maxDistance || t >= bestT) continue;
        const hy = o.y + t * d.y;
        if (hy < -hh || hy > hh) continue;
        const hx = o.x + t * d.x;
        const hz = o.z + t * d.z;
        const nx = hx * invRx2;
        const nz = hz * invRz2;
        const nl = Math.hypot(nx, nz);
        bestT = t;
        bestNormal = nl > 1e-6 ? { x: nx / nl, y: 0, z: nz / nl } : { x: 1, y: 0, z: 0 };
      }
    }
  }

  // Top (+hh) and bottom (-hh) caps
  if (Math.abs(d.y) > 1e-8) {
    for (const sign of [1, -1]) {
      const t = (sign * hh - o.y) / d.y;
      if (t < 0 || t > maxDistance || t >= bestT) continue;
      const hx = o.x + t * d.x;
      const hz = o.z + t * d.z;
      if (hx * hx * invRx2 + hz * hz * invRz2 <= 1 + 1e-6) {
        bestT = t;
        bestNormal = { x: 0, y: sign, z: 0 };
      }
    }
  }

  if (!bestNormal || !Number.isFinite(bestT)) return null;
  const hitPoint = Vec3Math.scaleAndAdd(origin, dir, bestT);
  const worldNormal = rot ? rotate(rot, bestNormal) : bestNormal;
  return { hit: true, point: hitPoint, normal: worldNormal, distance: bestT, bodyId: cyl.id };
}
