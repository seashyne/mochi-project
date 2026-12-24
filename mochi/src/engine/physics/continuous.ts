// Time-ordered world advancement. Recompute trajectories after every impact;
// a ray along the original trajectory would incorrectly fire occluded triggers.
import { RigidBody } from './body';
import { angularBound, convexCast, type Impact } from './convexCast';
import { CollisionDetector } from './collision';
import { Vec3Math as V } from './math';
import { approach, respond } from './impactResponse';
import { innerRadius } from './substeps';
import type { AABB } from './types';

interface Sweep extends AABB { body: RigidBody; moving: boolean }
interface Contact extends Impact { a: RigidBody; b: RigidBody }

export type CcdMode = 'auto' | 'always' | 'off';

export function needsContinuousCheck(body: RigidBody, travel: number) {
  return travel >= 0.25 * innerRadius(body.shape);
}

function fast(body: RigidBody, dt: number) {
  return body.type !== 'static' &&
    needsContinuousCheck(body, (V.length(body.velocity) + angularBound(body)) * dt);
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
  // Only moving endpoints can hit stationary scenery. Keep the same ordering
  // while skipping stationary pairs, even when many plates share an X range.
  const movers = sweeps.filter(item => item.moving);
  let nextMover = 0;
  const hits: Contact[] = [];
  const triggers: [number, string][] = [];
  let first = 1;
  for (let i = 0; i < sweeps.length; i++) {
    const left = sweeps[i], a = left.body;
    if (left.moving) nextMover++;
    const candidates = left.moving ? sweeps : movers;
    for (let j = left.moving ? i + 1 : nextMover; j < candidates.length; j++) {
      const right = candidates[j], b = right.body;
      if (right.min.x > left.max.x) break;
      if (left.max.y < right.min.y || left.min.y > right.max.y ||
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
      if (!hit.time && approach(a, b, hit.normal) <= 1e-9) continue;
      if (hit.time < first - 1e-12) hits.length = 0;
      first = Math.min(first, hit.time);
      hits.push({ ...hit, a, b });
    }
  }
  for (const [time, key] of triggers) if (time <= first + 1e-12) overlaps.add(key);
  return hits;
}

export function advanceContinuous(
  bodies: RigidBody[], dt: number, first: boolean, overlaps: Set<string>,
  players: boolean, threshold: number, mode: CcdMode
): void {
  let remaining = dt;
  // Each mover has its own bound. An exhausted mover remains a stationary
  // obstacle for the rest of this substep. Its live state resumes next step.
  let active = bodies;
  let counts: Map<RigidBody, number> | undefined;
  let start = first;
  while (remaining > 0) {
    const hits = mode === 'off' ? [] : earliest(active, remaining, overlaps, players, mode);
    const fraction = hits.length ? Math.min(1, hits[0].time) : 1;
    for (const body of active) body.integratePosition(remaining * fraction, start);
    if (!hits.length) return;
    start = false;
    counts ??= new Map();
    remaining *= 1 - fraction;
    const touched = new Set<RigidBody>();
    for (const { a, b, normal } of hits) {
      respond(a, b, normal, threshold);
      if (a.type !== 'static') touched.add(a);
      if (b.type !== 'static') touched.add(b);
    }
    for (const body of touched) {
      const count = (counts.get(body) ?? 0) + 1;
      counts.set(body, count);
      if (count < 32 || !remaining) continue;
      if (active === bodies) active = bodies.slice();
      active[active.indexOf(body)] = new RigidBody({
        id: body.id, type: 'static', position: body.position, rotation: body.rotation,
        shape: body.shape, material: body.material, userData: body.userData,
        canTouch: body.canTouch, canQuery: body.canQuery
      });
    }
  }
}
