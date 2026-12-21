// Diagnostics snapshot exposed by the room DO's /state endpoint. A standalone
// type keeps roomHttp and GameRoomDO decoupled from each other.

import type { PlayerPresence } from '../types/api';

export interface RoomStateSnapshot {
  activePlayers: number;
  players: PlayerPresence[];
  tick: number;
  gameId: string | null;
  scriptLoaded: boolean;
  scriptVersionId: string | null;
  shard: number | null;
  colliderCount?: number;
  authorityMode?: '3d-obb-collision';
  movementAudit?: { totalViolations: number; flaggedPlayers: number };
}
