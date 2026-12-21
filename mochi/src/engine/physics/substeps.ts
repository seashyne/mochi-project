import type { RigidBody } from './body';
import type { PhysicsVec3 } from './types';

/** Fast bodies are split into substeps so thin walls and floors are not skipped. */
export function computeSubSteps(
  bodies: Iterable<RigidBody>, dt: number, gravity: PhysicsVec3,
  maxSubSteps: number, maxSubStepDistance: number
): number {
  let steps = 1;
  const limit = Math.max(1, Math.floor(maxSubSteps));
  for (const body of bodies) {
    if (body.type === 'static') continue;
    const { velocity: v, force: f, invMass, shape } = body;
    const h = body.type === 'dynamic' ? dt : 0;
    // Bound both ends of the velocity interval, including launches from rest.
    const speed = Math.sqrt(Math.max(
      v.x ** 2 + v.y ** 2 + v.z ** 2,
      (v.x + (f.x * invMass + gravity.x) * h) ** 2 +
      (v.y + (f.y * invMass + gravity.y) * h) ** 2 +
      (v.z + (f.z * invMass + gravity.z) * h) ** 2
    ));
    const radius = innerRadius(shape);
    const stride = Math.max(1e-6, Math.min(radius, maxSubStepDistance));
    steps = Math.max(steps, Math.ceil(speed * dt / stride));
    if (steps >= limit) return limit;
  }
  return steps;
}

export function innerRadius(shape: RigidBody['shape']): number {
  return shape.type === 'box'
    ? Math.min(shape.halfExtents.x, shape.halfExtents.y, shape.halfExtents.z)
    : shape.type === 'sphere' ? shape.radius
    : Math.min(shape.radius, shape.radiusZ ?? shape.radius, shape.halfHeight);
}
