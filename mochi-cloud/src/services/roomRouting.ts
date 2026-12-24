// Hybrid room transport router: selects between Cloudflare Edge Durable Objects
// (zero-ops global 20 Hz + 3D OBB authority) and regional Rust 60 Hz dedicated
// game servers (mochi-game-server over WebTransport/WS) for large/competitive rooms.

import type { MochiEnv } from '../types/env';

export interface RoomTransportPlan {
  transport: 'edge-do' | 'dedicated-rust';
  protocol: 'ws' | 'webtransport+ws';
  tickRate: 20 | 60;
  authority: '3d-obb-collision' | 'rust-kernel-60hz';
  region: string;
  endpoint: string;
}

export interface TransportRouteInput {
  roomId: string;
  shard: number;
  capacity: number;
  preferDedicated?: boolean;
  regionHint?: string | null;
}

const DEDICATED_CAPACITY_THRESHOLD = 30;

function parseRegionMap(env: MochiEnv): Record<string, string> {
  const map: Record<string, string> = {};
  if (env.DEDICATED_SERVER_REGIONS) {
    try {
      const parsed = JSON.parse(env.DEDICATED_SERVER_REGIONS) as Record<string, unknown>;
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'string' && /^https?:\/\//i.test(val.trim())) {
          map[key.trim().toLowerCase()] = val.trim().replace(/\/+$/, '');
        }
      }
    } catch {
      // Ignore invalid JSON; fall back to DEDICATED_SERVER_URL or Edge DO.
    }
  }
  if (Object.keys(map).length === 0 && env.DEDICATED_SERVER_URL && /^https?:\/\//i.test(env.DEDICATED_SERVER_URL.trim())) {
    map.default = env.DEDICATED_SERVER_URL.trim().replace(/\/+$/, '');
  }
  return map;
}

export function resolveRoomTransport(env: MochiEnv, input: TransportRouteInput): RoomTransportPlan {
  const regions = parseRegionMap(env);
  const availableKeys = Object.keys(regions);
  const wantsDedicated = Boolean(input.preferDedicated) || input.capacity > DEDICATED_CAPACITY_THRESHOLD;

  if (wantsDedicated && availableKeys.length > 0) {
    const requested = input.regionHint?.trim().toLowerCase() ?? '';
    const region = requested && regions[requested] ? requested : availableKeys[0];
    const baseUrl = regions[region];
    return {
      transport: 'dedicated-rust',
      protocol: 'webtransport+ws',
      tickRate: 60,
      authority: 'rust-kernel-60hz',
      region,
      endpoint: `${baseUrl}/rooms/${encodeURIComponent(input.roomId)}?shard=${input.shard}`
    };
  }

  return {
    transport: 'edge-do',
    protocol: 'ws',
    tickRate: 20,
    authority: '3d-obb-collision',
    region: 'edge-auto',
    endpoint: `/api/v1/rooms/${encodeURIComponent(input.roomId)}/ws?shard=${input.shard}`
  };
}
