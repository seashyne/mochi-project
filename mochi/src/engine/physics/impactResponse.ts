// Scalar contact response for time-of-impact events. The cast uses a bound
// on angular travel, but only the velocity at the contact can transfer momentum.
import type { RigidBody } from './body';
import { angularBound } from './convexCast';
import { Vec3Math as V } from './math';
import { rotate, rotateInverse } from './oriented';
import type { PhysicsVec3 as Vec } from './types';
import { resolveVelocityContactTs } from './wasmSolver';

const zero = { x: 0, y: 0, z: 0 };

// Project onto the contact feature. On a flat face the support vertex alone
// is ambiguous, so use the opposing centre along unconstrained axes.
function lever(body: RigidBody, other: RigidBody, normal: Vec): Vec {
  const shape = body.shape;
  if (shape.type === 'sphere') return V.scale(normal, shape.radius);
  const m = body.getRotationMatrix();
  const offset = V.subtract(other.position, body.position);
  const p = m ? rotateInverse(m, offset) : offset;
  const n = m ? rotateInverse(m, normal) : normal;
  const face = (d: number, v: number, h: number) =>
    Math.abs(d) < 1e-5 ? V.clamp(v, -h, h) : Math.sign(d) * h;
  let point: Vec;
  if (shape.type === 'box') {
    const h = shape.halfExtents;
    point = { x: face(n.x, p.x, h.x), y: face(n.y, p.y, h.y), z: face(n.z, p.z, h.z) };
  } else {
    const rx = shape.radius, rz = shape.radiusZ ?? rx;
    const r = Math.hypot(n.x * rx, n.z * rz);
    const k = Math.max(1, Math.hypot(p.x / rx, p.z / rz));
    point = {
      x: r > 1e-6 ? n.x * rx * rx / r : p.x / k,
      y: face(n.y, p.y, shape.halfHeight),
      z: r > 1e-6 ? n.z * rz * rz / r : p.z / k
    };
  }
  return m ? rotate(m, point) : point;
}

// Body integration uses XYZ Euler rates. Project a world torque onto those
// three instantaneous rotation axes so speed and impulse are conjugate.
function angularAxis(body: RigidBody, arm: Vec, direction: Vec): Vec {
  const t = V.cross(arm, direction);
  const { x, y } = body.rotation;
  const c = Math.cos(x), s = Math.sin(x);
  return {
    x: t.x, y: t.y * c + t.z * s,
    z: t.x * Math.sin(y) + (t.z * c - t.y * s) * Math.cos(y)
  };
}

function speed(body: RigidBody, arm: Vec, direction: Vec): number {
  if (body.type === 'static') return 0;
  return V.dot(body.velocity, direction) + V.dot(body.angularVelocity, angularAxis(body, arm, direction));
}

export function approach(a: RigidBody, b: RigidBody, n: Vec): number {
  return speed(a, lever(a, b, n), n) - speed(b, lever(b, a, V.scale(n, -1)), n);
}

function apply(body: RigidBody, arm: Vec, impulse: Vec) {
  body.applyImpulse(impulse);
  body.applyAngularImpulse(angularAxis(body, arm, impulse));
}

function effectiveInverseMass(body: RigidBody, arm: Vec, direction: Vec) {
  return body.invMass + V.lengthSq(angularAxis(body, arm, direction)) * body.invInertia;
}

function surfaceVelocity(body: RigidBody, arm: Vec) {
  return {
    x: speed(body, arm, { ...zero, x: 1 }),
    y: speed(body, arm, { ...zero, y: 1 }),
    z: speed(body, arm, { ...zero, z: 1 })
  };
}

export function respond(a: RigidBody, b: RigidBody, normal: Vec, threshold: number) {
  if (!angularBound(a) && !angularBound(b)) {
    resolveVelocityContactTs({
      bodyA: a, bodyB: b, normal, depth: 0, contactPoint: V.lerp(a.position, b.position, 0.5)
    }, true, threshold);
    return;
  }
  const ra = lever(a, b, normal), rb = lever(b, a, V.scale(normal, -1));
  const closing = speed(a, ra, normal) - speed(b, rb, normal);
  if (closing <= 0) return;
  // A pure pivot striking fixed scenery stays at its safe angle. Remove only
  // the blocked rotation, preserving spin about the contact normal.
  if (a.type === 'static' || b.type === 'static') {
    const moving = a.type === 'static' ? b : a;
    if (!V.lengthSq(moving.velocity) && Math.min(a.material.restitution, b.material.restitution) === 0) {
      const axis = angularAxis(moving, moving === a ? ra : rb, normal);
      const k = V.lengthSq(axis);
      if (k > 1e-14) {
        const w = moving.angularVelocity;
        const next = V.scaleAndAdd(w, axis, -V.dot(w, axis) / k);
        V.set(w, next.x, next.y, next.z);
        return;
      }
    }
  }
  const mass = (d: Vec) => effectiveInverseMass(a, ra, d) + effectiveInverseMass(b, rb, d);
  const bounce = closing > threshold ? Math.min(a.material.restitution, b.material.restitution) : 0;
  const magnitude = closing * (1 + bounce) / mass(normal);
  apply(a, ra, V.scale(normal, -magnitude));
  apply(b, rb, V.scale(normal, magnitude));
  const rel = V.subtract(surfaceVelocity(a, ra), surfaceVelocity(b, rb));
  const tangent = V.scaleAndAdd(rel, normal, -V.dot(rel, normal));
  const length = V.length(tangent);
  if (length < 1e-8) return;
  const dir = V.scale(tangent, 1 / length);
  const friction = Math.sqrt(a.material.friction * b.material.friction);
  const drag = Math.min(length / mass(dir), friction * magnitude);
  apply(a, ra, V.scale(dir, -drag));
  apply(b, rb, V.scale(dir, drag));
}
