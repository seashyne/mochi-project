// Realtime room WebSocket helper and client for Mochi Web Platform

import { resolveDefaultApiUrl } from './client';
import { decodeRoomFrame } from './roomBinary';
import { RoomEvent } from './types';

export interface RoomAssignmentPlan {
  baseRoomId: string;
  roomId: string;
  shard: number;
  players: number;
  capacity: number;
  transport: 'edge-do' | 'dedicated-rust';
  protocol: 'ws' | 'webtransport+ws';
  tickRate: 20 | 60;
  authority: '3d-obb-collision' | 'rust-kernel-60hz';
  region: string;
  endpoint: string;
}

/** Asks the control plane whether to connect to Edge DO or a regional 60 Hz Rust node. */
export async function resolveRoomAssignment(
  roomId: string,
  options?: { baseUrl?: string; preferDedicated?: boolean; region?: string }
): Promise<RoomAssignmentPlan | null> {
  const base = (options?.baseUrl || resolveDefaultApiUrl()).trim().replace(/\/+$/, '');
  const qs = new URLSearchParams();
  if (options?.preferDedicated) qs.set('prefer', 'dedicated');
  if (options?.region) qs.set('region', options.region);
  const query = qs.toString();
  try {
    const res = await fetch(`${base}/api/v1/rooms/${encodeURIComponent(roomId)}/assign${query ? `?${query}` : ''}`);
    if (!res.ok) return null;
    return (await res.json()) as RoomAssignmentPlan;
  } catch {
    return null;
  }
}

/** Converts an assigned transport endpoint (Edge DO relative path or Dedicated Rust URL) into a ws/wss URL. */
export function buildAssignedWebSocketUrl(
  plan: Pick<RoomAssignmentPlan, 'endpoint'>,
  params: { token?: string; playerId?: string; binary?: boolean; gameId?: string; accessCode?: string; fallbackBaseUrl?: string }
): string {
  const raw = plan.endpoint.trim();
  const absolute = /^https?:\/\//i.test(raw) || /^wss?:\/\//i.test(raw)
    ? raw
    : `${(params.fallbackBaseUrl || resolveDefaultApiUrl()).trim().replace(/\/+$/, '')}${raw.startsWith('/') ? raw : `/${raw}`}`;
  const url = new URL(absolute.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:'));
  if (params.token) url.searchParams.set('token', params.token);
  if (params.playerId) url.searchParams.set('playerId', params.playerId);
  if (params.binary) url.searchParams.set('binary', '1');
  if (params.gameId) url.searchParams.set('gameId', params.gameId);
  if (params.accessCode?.trim()) url.searchParams.set('accessCode', params.accessCode.trim());
  return url.toString();
}

export function getRoomWebSocketUrl(
  roomId: string,
  token?: string,
  playerId?: string,
  customBaseUrl?: string,
  binary?: boolean,
  gameId?: string,
  shard?: number,
  accessCode?: string
): string {
  const base = (customBaseUrl || resolveDefaultApiUrl()).trim().replace(/\/+$/, '');
  const isSecure = base.startsWith('https:');
  const wsProto = isSecure ? 'wss:' : 'ws:';
  const host = base.replace(/^https?:\/\//, '');

  const cleanRoomId = encodeURIComponent(roomId);
  const searchParams = new URLSearchParams();
  if (token) {
    searchParams.set('token', token);
  }
  if (playerId) {
    searchParams.set('playerId', playerId);
  }
  if (binary) {
    searchParams.set('binary', '1');
  }
  // The room resolves its server script and player data from the game record.
  if (gameId) {
    searchParams.set('gameId', gameId);
  }
  // Pinning a shard lets a party land in the same room instance.
  if (shard !== undefined) {
    searchParams.set('shard', String(shard));
  }
  if (accessCode && accessCode.trim()) {
    searchParams.set('accessCode', accessCode.trim());
  }

  const query = searchParams.toString();
  return `${wsProto}//${host}/api/v1/rooms/${cleanRoomId}/ws${query ? `?${query}` : ''}`;
}

export type RoomEventHandler = (event: RoomEvent) => void;

/** Reads a pinned shard from a query string (`?shard=2`). */
export function readShardParam(search?: string): number | undefined {
  const raw = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const value = new URLSearchParams(raw).get('shard');
  if (!value || !/^\d+$/.test(value)) return undefined;
  return Number(value);
}

/** Reads a reserved private server code from a query string (`?accessCode=vip_...`). */
export function readAccessCodeParam(search?: string): string | undefined {
  const raw = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const value = new URLSearchParams(raw).get('accessCode')?.trim();
  return value ? value : undefined;
}

/** Builds a shareable link that drops a friend into the same room instance. */
export function buildRoomInviteUrl(shard: number | null, location?: { origin: string; pathname: string }): string {
  const origin = location?.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const pathname = location?.pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const query = shard === null ? '' : `?shard=${shard}`;
  return `${origin}${pathname}${query}`;
}

export class RealtimeRoomClient {
  private socket: WebSocket | null = null;
  private handlers: Set<RoomEventHandler> = new Set();
  private pingIntervalId: ReturnType<typeof setInterval> | null = null;
  private assignedPlan: RoomAssignmentPlan | null = null;

  constructor(
    public readonly roomId: string,
    private token?: string,
    private playerId?: string,
    private baseUrl?: string,
    private binary?: boolean,
    private gameId?: string,
    private shard?: number,
    private accessCode?: string,
    private explicitEndpoint?: string
  ) {}

  public getTransportPlan(): RoomAssignmentPlan | null {
    return this.assignedPlan;
  }

  public connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = this.explicitEndpoint
        ? buildAssignedWebSocketUrl(
            { endpoint: this.explicitEndpoint },
            {
              token: this.token,
              playerId: this.playerId,
              binary: this.binary,
              gameId: this.gameId,
              accessCode: this.accessCode,
              fallbackBaseUrl: this.baseUrl
            }
          )
        : getRoomWebSocketUrl(
            this.roomId,
            this.token,
            this.playerId,
            this.baseUrl,
            this.binary,
            this.gameId,
            this.shard,
            this.accessCode
          );
      try {
        this.socket = new WebSocket(url);
        this.socket.binaryType = 'arraybuffer';
      } catch (err) {
        reject(err);
        return;
      }

      this.socket.onopen = () => {
        this.startHeartbeat();
        resolve();
      };

      this.socket.onerror = (err) => {
        reject(err);
      };

      this.socket.onmessage = (messageEvent) => {
        if (messageEvent.data instanceof ArrayBuffer) {
          const decoded = decodeRoomFrame(messageEvent.data);
          if (decoded) this.emit(decoded);
          return;
        }
        if (typeof messageEvent.data !== 'string') return;
        try {
          const parsed = JSON.parse(messageEvent.data) as RoomEvent;
          this.emit(parsed);
        } catch {
          // Ignore malformed payloads from the room
        }
      };

      this.socket.onclose = () => {
        this.stopHeartbeat();
      };
    });
  }

  public subscribe(handler: RoomEventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private emit(event: RoomEvent): void {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (err) {
        console.error('Room event handler error:', err);
      }
    }
  }

  public send(event: RoomEvent): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(event));
    }
  }

  public isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }

  public disconnect(): void {
    this.stopHeartbeat();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.handlers.clear();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingIntervalId = setInterval(() => {
      this.send({ type: 'ping', timestamp: Date.now() });
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.pingIntervalId) {
      clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }
  }
}
