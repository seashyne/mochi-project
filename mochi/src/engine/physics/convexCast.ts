// Reference for mochi-kernel/ccd.rs. Support maps describe the real convex
// surfaces, including elliptical caps, rather than their broadphase bounds.
import type { RigidBody } from './body';
import { Vec3Math as V } from './math';
import { rotate, rotateInverse, rotationMatrix } from './oriented';
import type { PhysicsVec3 as Vec } from './types';
import { getWasmKernel } from './wasmPhysics';

export interface Impact { time: number; normal: Vec }
const { add, subtract: sub, scale, length, dot, scaleAndAdd: move } = V;
const zero = { x: 0, y: 0, z: 0 };
const sign = (x: number) => Math.abs(x) < 1e-14 ? 0 : Math.sign(x);
const velocity = (b: RigidBody) => b.type === 'static' ? zero : b.velocity;
const spin = (b: RigidBody) => b.type === 'static' ? zero : b.angularVelocity;

export function angularBound(b: RigidBody): number {
  const s = b.shape;
  if (s.type === 'sphere') return 0;
  const w = spin(b);
  const speed = Math.abs(w.x) + Math.abs(w.y) + Math.abs(w.z);
  if (!speed) return 0;
  return speed * (s.type === 'box' ? length(s.halfExtents)
    : Math.hypot(s.radius, s.halfHeight, s.radiusZ ?? s.radius));
}

function support(b: RigidBody, m: number[], n: Vec): Vec {
  const s = b.shape;
  if (s.type === 'sphere') return scale(n, s.radius);
  const { x, y, z } = rotateInverse(m, n);
  if (s.type === 'box') {
    const h = s.halfExtents;
    return rotate(m, { x: sign(x) * h.x, y: sign(y) * h.y, z: sign(z) * h.z });
  }
  const rz = s.radiusZ ?? s.radius;
  const r = Math.max(1e-30, Math.sqrt((s.radius * x) ** 2 + (rz * z) ** 2));
  return rotate(m, { x: s.radius ** 2 * x / r, y: sign(y) * s.halfHeight, z: rz ** 2 * z / r });
}

function reduce(p: Vec[]): Vec {
  let best = p[0], mask = 1;
  function take(v: Vec, bits: number) {
    if (dot(v, v) < dot(best, best)) { best = v; mask = bits; }
  }
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    take(a, 1 << i);
    for (let j = 0; j < i; j++) {
      const b = sub(p[j], a), bb = dot(b, b), ab = -dot(a, b);
      const bits = (1 << i) | (1 << j);
      if (ab > 0 && ab < bb) take(move(a, b, ab / bb), bits);
      for (let k = 0; k < j; k++) {
        const c = sub(p[k], a), bc = dot(b, c), cc = dot(c, c), ac = -dot(a, c);
        const det = bb * cc - bc * bc, u = ab * cc - ac * bc, v = ac * bb - ab * bc;
        if (u > 0 && v > 0 && u + v < det) {
          take(move(move(a, b, u / det), c, v / det), bits | (1 << k));
        }
      }
    }
  }
  let size = 0;
  for (let i = 0; i < p.length; i++) if (mask & (1 << i)) p[size++] = p[i];
  p.length = size;
  return best;
}

export function castTs(a: RigidBody, b: RigidBody, dt: number): Impact | null {
  const offset = sub(b.position, a.position);
  const travel = scale(sub(velocity(a), velocity(b)), dt);
  const angular = (angularBound(a) + angularBound(b)) * dt;
  let time = 0, last = zero;
  for (let step = 0; step < 128; step++) {
    const centre = move(offset, travel, -time);
    const ma = rotationMatrix(move(a.rotation, spin(a), time * dt));
    const mb = rotationMatrix(move(b.rotation, spin(b), time * dt));
    const simplex: Vec[] = [];
    let v = centre, gap = -Infinity, normal = last;
    for (let i = 0; i < 48; i++) {
      const distance = length(v);
      if (distance < 1e-8) break;
      const n = scale(v, 1 / distance);
      const w = sub(add(centre, support(b, mb, scale(n, -1))), support(a, ma, n));
      const plane = dot(w, n);
      if (plane > gap) { gap = plane; normal = n; }
      if (distance - plane <= 1e-9 || plane > distance * 0.999999) break;
      simplex.push(w);
      v = reduce(simplex);
    }
    // The closest simplex point can reach the origin before the last
    // support plane converges. Retest face normals at a flush start.
    if (time === 0 && gap <= 1e-7) {
      for (const [body, basis] of [[a, ma], [b, mb]] as const) {
        if (body.shape.type === 'sphere') continue;
        for (let i = 0; i < 3; i++) {
          const dir = { x: basis[i], y: basis[i + 3], z: basis[i + 6] };
          const n = dot(centre, dir) < 0 ? scale(dir, -1) : dir;
          const w = sub(add(centre, support(b, mb, scale(n, -1))), support(a, ma, n));
          const plane = dot(w, n);
          if (plane > gap) { gap = plane; normal = n; }
        }
      }
    }
    if (gap <= 1e-7) {
      if (time === 0 && gap < -1e-8) return null;
      if (time > 0 && gap <= 0) normal = last;
      return dot(travel, normal) + angular <= 1e-12 ? null : { time, normal };
    }
    const closing = dot(travel, normal) + angular;
    if (closing <= 0) return null;
    last = normal;
    time += gap / closing;
    if (time > 1 + 1e-12) return null;
  }
  return { time, normal: last };
}

function pack(out: Float64Array, i: number, b: RigidBody, dt: number) {
  const s = b.shape;
  out[i++] = s.type === 'sphere' ? 0 : s.type === 'box' ? 1 : 2;
  out[i++] = s.type === 'box' ? s.halfExtents.x : s.radius;
  out[i++] = s.type === 'box' ? s.halfExtents.y : s.type === 'sphere' ? 0 : s.halfHeight;
  out[i++] = s.type === 'box' ? s.halfExtents.z : s.type === 'sphere' ? 0 : s.radiusZ ?? s.radius;
  function write(v: Vec, k: number) {
    out[i++] = v.x * k;
    out[i++] = v.y * k;
    out[i++] = v.z * k;
  }
  write(b.position, 1);
  write(velocity(b), dt);
  write(b.rotation, 1);
  write(spin(b), dt);
}

export function convexCast(a: RigidBody, b: RigidBody, dt: number): Impact | null {
  if (a.surface || b.surface) return (a.surface ?? b.surface)!.cast(a, b, dt);
  const kernel = getWasmKernel();
  if (!kernel?.convex_cast) return castTs(a, b, dt);
  kernel.scratch_reset();
  const ptr = kernel.scratch_alloc(36 * 8, 8);
  if (!ptr) return castTs(a, b, dt);
  const data = new Float64Array(kernel.memory.buffer, ptr, 36);
  pack(data, 0, a, dt);
  pack(data, 16, b, dt);
  kernel.convex_cast(ptr);
  return data[32] < 0 ? null : { time: data[32], normal: { x: data[33], y: data[34], z: data[35] } };
}
