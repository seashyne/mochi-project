import type { RigidBody } from './body';
import { Vec3Math } from './math';
import { rotate, rotateInverse, rotationMatrix } from './oriented';
import type { PhysicsVec3 } from './types';

/** Carries a world-space point through the same Euler update as the platform. */
export function platformDisplacement(position: PhysicsVec3, platform: RigidBody, dt: number): PhysicsVec3 {
  const { rotation, angularVelocity } = platform;
  const translation = Vec3Math.scale(platform.velocity, dt);
  if (!angularVelocity.x && !angularVelocity.y && !angularVelocity.z) return translation;
  const current = platform.getRotationMatrix() ?? rotationMatrix(rotation);
  const next = rotationMatrix(Vec3Math.scaleAndAdd(rotation, angularVelocity, dt));
  const offset = Vec3Math.subtract(position, platform.position);
  const nextOffset = rotate(next, rotateInverse(current, offset));
  return Vec3Math.add(translation, Vec3Math.subtract(nextOffset, offset));
}
