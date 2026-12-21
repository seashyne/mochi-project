// Time-ordered world advancement. Recompute trajectories after every impact;
// a ray along the original trajectory would incorrectly fire occluded triggers.
import type { RigidBody } from './body';
import { angularBound, convexCast, type Impact } from './convexCast';
import { CollisionDetector } from './collision';
import { Vec3Math as V } from './math';
import { resolveVelocityContactTs } from './wasmSolver';
import { innerRadius } from './substeps';
import type { AABB } from './types';

interface Sweep extends AABB { body: RigidBody; moving: boolean }
interface Contact extends Impact { a: RigidBody; b: RigidBody }

export type CcdMode = 'auto' | 'always' | 'off';

function fast(body: RigidBody, dt: number) {
  return body.type !== 'static' &&
    (V.length(body.velocity) + angularBound(body)) * dt >= 0.25 * innerRadius(body.shape);
}

function sweep(body: RigidBody, dt: number): Sweep {
  const { min, max } = body.getAABB();
  const v = body.velocity;
  const pad = angularBound(body) * dt;
  if (body.type === 'static' || (!pad && !v.x && !v.y && !v.z)) {
    return { body, min, max, moving: false };
  }
  return {
    body, moving: true,
    min: {
      x: min.x + Math.min(0, v.x * dt) - pad,
      y: min.y + Math.min(0, v.y * dt) - pad,
      z: min.z + Math.min(0, v.z * dt) - pad
    },
    max: {
      x: max.x + Math.max(0, v.x * dt) + pad,
      y: max.y + Math.max(0, v.y * dt) + pad,
      z: max.z + Math.max(0, v.z * dt) + pad
    }
  };
}

function earliest(bodies: RigidBody[], dt: number, overlaps: Set<string>, players: boolean, mode: CcdMode): Contact[] {
  if (mode === 'auto' && !bodies.some(body => fast(body, dt))) return [];
  const sweeps = bodies.map(body => sweep(body, dt)).sort((a, b) => a.min.x - b.min.x);
  const hits: Contact[] = [];
  const triggers: [number, string][] = [];
  let first = 1;
  for (let i = 0; i < sweeps.length; i++) {
    const left = sweeps[i], a = left.body;
    for (let j = i + 1; j < sweeps.length; j++) {
      const right = sweeps[j], b = right.body;
      if (right.min.x > left.max.x) break;
      if ((!left.moving && !right.moving) || left.max.y < right.min.y || left.min.y > right.max.y ||
          left.max.z < right.min.z || left.min.z > right.max.z) continue;
      if (mode === 'auto' && !fast(a, dt) && !fast(b, dt)) continue;
      if (!players && a.userData.isPlayer === true && b.userData.isPlayer === true) continue;
      const trigger = a.isTrigger || b.isTrigger;
      if (trigger ? !a.canTouch || !b.canTouch : a.isPassThrough || b.isPassThrough || !(a.invMass + b.invMass)) continue;
      const initial = CollisionDetector.testCollision(a, b);
      const hit = initial ? { time: 0, normal: initial.normal } : convexCast(a, b, dt);
      if (!hit || hit.time > first + 1e-12) continue;
      if (trigger) {
        triggers.push([hit.time, a.isTrigger ? `${a.id}__${b.id}` : `${b.id}__${a.id}`]);
        continue;
      }
      const closing = V.dot(V.subtract(a.velocity, b.velocity), hit.normal);
      if (!hit.time && closing + angularBound(a) + angularBound(b) <= 1e-9) continue;
      if (hit.time < first - 1e-12) hits.length = 0;
      first = Math.min(first, hit.time);
      hits.push({ ...hit, a, b });
    }
  }
  for (const [time, key] of triggers) if (time <= first + 1e-12) overlaps.add(key);
  return hits;
}

function respond({ a, b, normal }: Contact, threshold: number) {
  // The discrete solver uses centre impulses. Arrest rotating dynamic colliders
  // at the safe orientation and let driven rotors push at their speed bound.
  for (const body of [a, b]) {
    if (body.type === 'dynamic' && angularBound(body)) V.set(body.angularVelocity, 0, 0, 0);
  }
  const spin = angularBound(a) + angularBound(b);
  const closing = V.dot(V.subtract(a.velocity, b.velocity), normal);
  if (spin && closing <= -spin + 1e-9) return;
  resolveVelocityContactTs({
    bodyA: a, bodyB: b, normal, depth: 0, contactPoint: V.lerp(a.position, b.position, 0.5)
  }, true, threshold);
  if (spin) {
    const speed = V.dot(V.subtract(b.velocity, a.velocity), normal);
    const impulse = V.scale(normal, Math.max(0, spin - speed) / (a.invMass + b.invMass));
    a.applyImpulse(V.scale(impulse, -1));
    b.applyImpulse(impulse);
  }
}

export function advanceContinuous(
  bodies: RigidBody[], dt: number, first: boolean, overlaps: Set<string>,
  players: boolean, threshold: number, mode: CcdMode
): void {
  let remaining = dt;
  // Fail closed for pathological impact chains rather than tunnelling through
  // the final obstacle. Simultaneous contacts consume a single event.
  for (let event = 0; event < 32 && remaining > 0; event++) {
    const hits = mode === 'off' ? [] : earliest(bodies, remaining, overlaps, players, mode);
    const fraction = hits.length ? Math.min(1, hits[0].time) : 1;
    for (const body of bodies) body.integratePosition(remaining * fraction, first && event === 0);
    if (!hits.length) return;
    for (const hit of hits) respond(hit, threshold);
    remaining *= 1 - fraction;
  }
}
