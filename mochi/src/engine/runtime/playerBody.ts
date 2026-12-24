import { RigidBody } from '../physics/body';
import type { RuntimeVec3 } from './types';

// Use the same clearance in the editor, playtest and published runtime.
export const PLAYER_RADIUS = 0.6;

export function createPlayerRigidBody(
  playerId: string, position: RuntimeVec3 = { x: 0, y: 1, z: 0 }
): RigidBody {
  return new RigidBody({
    id: playerId, type: 'dynamic', position,
    shape: { type: 'sphere', radius: PLAYER_RADIUS },
    material: { friction: 0.4, restitution: 0 },
    userData: { isPlayer: true }
  });
}
