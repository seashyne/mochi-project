// A joint solve proposes a new pose. Sweep the net translation once after
// convergence so intermediate iterations cannot fire touches or add momentum.
import { RigidBody } from './body';
import { type ConstraintSolver, resolveConstraintBody } from './constraints';
import { advanceContinuous, needsContinuousCheck, type CcdMode } from './continuous';
import { Vec3Math as V } from './math';
import type { PhysicsVec3 } from './types';

function snapshot(body: RigidBody, start?: PhysicsVec3): RigidBody {
  // The integration phase has already advanced the surroundings. Even a
  // kinematic platform is stationary during the subsequent correction.
  if (!start && body.type === 'static' && !V.lengthSq(body.velocity)) return body;
  return new RigidBody({
    id: body.id, shape: body.shape, rotation: body.rotation, position: start ?? body.position,
    type: start ? 'dynamic' : 'static', mass: body.mass,
    velocity: start ? V.subtract(body.position, start) : undefined,
    material: { friction: 0, restitution: 0 }, isTrigger: body.isTrigger,
    isPassThrough: body.isPassThrough, canTouch: body.canTouch, userData: body.userData
  });
}

export function solveJointMotion(
  solver: ConstraintSolver, bodies: Map<string, RigidBody>, dt: number, iterations: number,
  mode: CcdMode, players: boolean, overlaps: Set<string>
): void {
  const joints = solver.list();
  if (!joints.length || iterations <= 0) return;
  if (mode === 'off') return solver.solve(bodies, dt, iterations);

  const starts = new Map<RigidBody, PhysicsVec3>();
  function remember(id: string) {
    const body = resolveConstraintBody(bodies, id);
    if (body?.type === 'dynamic' && !starts.has(body)) starts.set(body, V.clone(body.position));
  }
  for (const joint of joints) {
    remember(joint.bodyAId);
    remember(joint.bodyBId);
  }
  solver.solve(bodies, dt, iterations);

  let needsCast = false;
  for (const [body, start] of starts) {
    const distance = V.distance(body.position, start);
    if (!distance) starts.delete(body);
    else if (mode === 'always' || needsContinuousCheck(body, distance)) needsCast = true;
  }
  if (!needsCast) return;

  // A unit interval turns corrections into relative displacements. Let both
  // endpoints slide, without copying any artificial velocity to the real bodies.
  const poses = Array.from(bodies.values(), body => snapshot(body, starts.get(body)));
  advanceContinuous(poses, 1, false, overlaps, players, Infinity, 'always');
  for (const pose of poses) {
    if (pose.type !== 'dynamic') continue;
    const body = bodies.get(pose.id)!;
    const p = pose.position;
    V.set(body.position, p.x, p.y, p.z);
    body.updateAABB();
  }
}
