// WebSocket room event contracts, presence frames, and replication payloads.

export type RoomEventType =
  | 'join'
  | 'leave'
  | 'player_state'
  | 'player_respawn'
  | 'player_emote'
  | 'chat'
  | 'room_state'
  | 'player_joined'
  | 'player_left'
  | 'ping'
  | 'pong'
  | 'script_rpc'
  | 'state_replicate'
  | 'transform_delta'
  | 'world_op'
  | 'leaderstats'
  | 'voice_signal'
  | 'voice_state';

export interface ScriptRpcPayload {
  eventName: string;
  data?: unknown;
  targetPlayerId?: string;
}

export interface StateReplicatePayload {
  key: string;
  value: unknown;
  version?: number;
}

/** Wire shape of `transform_delta`; see docs/REPLICATION.md. */
export interface TransformDeltaPayload {
  tick: number;
  entries: Array<{ id: string; x: number; y: number; z: number; ry: number }>;
  removed: string[];
}

export interface RoomEvent<T = unknown> {
  type: RoomEventType;
  senderId?: string;
  timestamp?: number;
  data?: T;
}

export interface PlayerPresence {
  id: string;
  username: string;
  x?: number;
  y?: number;
  z?: number;
  rotation?: number;
  joinedAt: number;
  stats?: Record<string, number | string>;
  voiceActive?: boolean;
  voiceMuted?: boolean;
}
