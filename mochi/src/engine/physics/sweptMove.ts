// Explicit displacement against a snapshot of the world. The target bodies
// do not advance here, since PhysicsWorld.step owns their integration.
import { RigidBody } from './body';
import { CollisionDetector } from './collision';
import { convexCast } from './convexCast';
import { Vec3Math as V } from './math';
import type { PhysicsVec3 } from './types';

export function sweptMove(
  body: RigidBody, delta: PhysicsVec3, bodies: RigidBody[], ignore: string | undefined,
  players: boolean, pending: Set<string>
): number {
  if (!Number.isFinite(V.lengthSq(delta))) return 0;
  if (!delta.x && !delta.y && !delta.z) return 1;
  const mover = new RigidBody({
    id: body.id,
    shape: body.shape, position: body.position, rotation: body.rotation, velocity: delta
  });
  const { min, max } = body.getAABB();
  const lo = V.min(min, V.add(min, delta)), hi = V.max(max, V.add(max, delta));
  const triggers: [number, string][] = [];
  let fraction = 1;
  for (const other of bodies) {
    if (other === body || other.id === ignore) continue;
    if (!players && body.userData.isPlayer === true && other.userData.isPlayer === true) continue;
    const bounds = other.getAABB();
    if (bounds.min.x > hi.x || bounds.max.x < lo.x || bounds.min.y > hi.y ||
        bounds.max.y < lo.y || bounds.min.z > hi.z || bounds.max.z < lo.z) continue;
    const trigger = body.isTrigger || other.isTrigger;
    if (trigger ? !body.canTouch || !other.canTouch : body.isPassThrough || other.isPassThrough) continue;
    const target = other.type === 'static' ? other : new RigidBody({
      id: other.id, type: 'static', shape: other.shape, position: other.position, rotation: other.rotation
    });
    const initial = CollisionDetector.testCollision(mover, target);
    const hit = initial ? { time: 0, normal: initial.normal } : convexCast(mover, target, 1);
    if (!hit) continue;
    if (trigger) {
      triggers.push([hit.time, body.isTrigger ? `${body.id}__${other.id}` : `${other.id}__${body.id}`]);
    } else if (V.dot(delta, hit.normal) > 1e-10) {
      fraction = Math.min(fraction, hit.time);
    }
  }
  for (const [time, key] of triggers) if (time <= fraction) pending.add(key);
  const p = V.scaleAndAdd(body.position, delta, fraction);
  V.set(body.position, p.x, p.y, p.z);
  body.updateAABB();
  return fraction;
}
