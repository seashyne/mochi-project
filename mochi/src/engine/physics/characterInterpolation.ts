import type { PhysicsVec3 } from './types';

export function interpolateCharacterPosition(
  out: PhysicsVec3, previous: PhysicsVec3, current: PhysicsVec3, alpha: number
): void {
  const dx = current.x - previous.x;
  const dy = current.y - previous.y;
  const dz = current.z - previous.z;
  // Respawns and other large teleports should appear immediately.
  const t = dx * dx + dy * dy + dz * dz > 9 ? 1 : alpha;
  out.x = previous.x + dx * t;
  out.y = previous.y + dy * t;
  out.z = previous.z + dz * t;
}
