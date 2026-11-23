// M36 tests: consecutive movement-envelope streak audit, automatic Trust Queue
// flagging, and multi-room GameRoomDO load harness metrics.

import { describe, expect, it } from 'vitest';
import { GameRoomDO } from '../src/do/GameRoomDO';
import { MovementAuditGuard } from '../src/do/movementAudit';
import type { MochiEnv } from '../src/types/env';
import { buildRoomWsUrl, runRoomLoadBench, summarizeLatencies } from '../../scripts/load-rooms.mjs';

class MockRoomSocket {
  public accepted = false;
  public closed = false;
  public sent: string[] = [];
  private listeners = new Map<string, Array<(ev: unknown) => void>>();

  accept(): void { this.accepted = true; }
  close(): void { this.closed = true; }
  send(data: unknown): void {
    this.sent.push(typeof data === 'string' ? data : '<binary>');
  }
  addEventListener(type: string, fn: (ev: unknown) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  emit(type: string, ev: unknown): void {
    for (const fn of this.listeners.get(type) ?? []) fn(ev);
  }
}

function makeRoomEnv() {
  const insertedReports: Array<unknown[]> = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({
        __args: args,
        first: async () => null,
        all: async () => ({ results: [] }),
        run: async () => {
          if (sql.includes('INSERT INTO player_reports')) {
            insertedReports.push(args);
          }
          return { success: true };
        }
      })
    })
  } as unknown as D1Database;

  const state = {
    id: { toString: () => 'do_room_m36_audit' },
    storage: new Map(),
    waitUntil: () => {}
  } as unknown as DurableObjectState;

  const env = { DB: db, ENVIRONMENT: 'test' } as unknown as MochiEnv;
  return { env, state, insertedReports };
}

describe('M36 MovementAuditGuard & Trust Queue Telemetry', () => {
  it('ignores transient rejections that recover and flags 5 consecutive violations once per session', () => {
    const guard = new MovementAuditGuard({ streakThreshold: 5, windowMs: 10_000 });
    const rejected = { accepted: false, x: 0, y: 0, z: 0, reason: 'teleport' as const };
    const accepted = { accepted: true, x: 1, y: 0, z: 0 };

    // 3 rejections followed by valid frame resets streak
    for (let i = 0; i < 3; i += 1) {
      expect(guard.record('p1', 'Walker', rejected, 1000 + i * 50)).toBeNull();
    }
    expect(guard.record('p1', 'Walker', accepted, 1200)).toBeNull();
    expect(guard.getPlayerStats('p1')?.streak).toBe(0);

    // 5 consecutive violations within 10s emits exactly 1 alert
    let alert = null;
    for (let i = 0; i < 6; i += 1) {
      const next = guard.record('p1', 'Walker', rejected, 2000 + i * 50);
      if (next) alert = next;
    }
    expect(alert).not.toBeNull();
    expect(alert?.streak).toBe(5);
    expect(alert?.reason).toBe('teleport');
    expect(guard.summary()).toEqual({ totalViolations: 9, flaggedPlayers: 1 });
  });

  it('auto-inserts a player_reports Trust Queue row and exposes movementAudit in /state', async () => {
    const { env, state, insertedReports } = makeRoomEnv();
    const room = new GameRoomDO(state, env);
    const ws = new MockRoomSocket();

    await room.joinRoom(ws as unknown as WebSocket, {
      playerId: 'cheater_1',
      username: 'WarpUser',
      binary: false,
      gameId: 'game_obby'
    });

    // 2 valid micro-steps (0 flags)
    ws.emit('message', { data: JSON.stringify({ type: 'player_state', data: { x: 0.2, y: 0, z: 0 } }) });
    ws.emit('message', { data: JSON.stringify({ type: 'player_state', data: { x: 0.4, y: 0, z: 0 } }) });
    expect(insertedReports).toHaveLength(0);

    // 5 consecutive massive teleports (> 25m per packet) -> triggers 1 Trust Queue row
    for (let i = 1; i <= 6; i += 1) {
      ws.emit('message', {
        data: JSON.stringify({ type: 'player_state', data: { x: i * 1000, y: 0, z: 0 } })
      });
    }

    await new Promise((r) => setTimeout(r, 15));
    expect(insertedReports).toHaveLength(1);
    const args = insertedReports[0];
    expect(args[1]).toBe('system_anti_cheat');
    expect(args[3]).toBe('cheater_1');
    expect(args[4]).toBe('WarpUser');
    expect(args[5]).toBe('game_obby');
    expect(String(args[7])).toContain('5 consecutive teleport violations');

    const snapRes = await room.fetch(new Request('https://room.internal/state'));
    const snap = (await snapRes.json()) as { movementAudit: { totalViolations: number; flaggedPlayers: number } };
    expect(snap.movementAudit).toEqual({ totalViolations: 6, flaggedPlayers: 1 });
  });
});

describe('M36 Multi-Room Live Load Harness & Latency Summary', () => {
  it('computes accurate latency percentiles and drives concurrent GameRoomDO sessions', async () => {
    expect(buildRoomWsUrl('https://api.mochi.games/', 'arena#1', 'p1', 'g1')).toBe(
      'wss://api.mochi.games/api/v1/rooms/arena%231/ws?playerId=p1&username=Bench_p1&binary=0&gameId=g1'
    );
    expect(summarizeLatencies([1, 5, 10, 20, 100])).toEqual({
      count: 5,
      p50Ms: 10,
      p95Ms: 20,
      maxMs: 100,
      avgMs: 27.2
    });

    const rooms = new Map<string, GameRoomDO>();
    const benchResult = await runRoomLoadBench(
      { url: 'ws://local.test', rooms: 2, clients: 15, ticks: 15, intervalMs: 1, pingEvery: 5, gameId: 'bench' },
      (wsUrl: string) => {
        const parsed = new URL(wsUrl.replace(/^ws:/, 'http:'));
        const roomKey = parsed.pathname.split('/')[4] ?? 'default';
        let room = rooms.get(roomKey);
        if (!room) {
          const { env, state } = makeRoomEnv();
          room = new GameRoomDO(state, env);
          rooms.set(roomKey, room);
        }
        const playerId = parsed.searchParams.get('playerId') ?? 'p';
        const username = parsed.searchParams.get('username') ?? 'U';

        const listeners = new Map<string, Array<(ev: unknown) => void>>();
        const clientView = {
          addEventListener: (t: string, fn: (ev: unknown) => void) => {
            const list = listeners.get(t) ?? [];
            list.push(fn);
            listeners.set(t, list);
          },
          send: (raw: string) => serverSocket.emit('message', { data: raw }),
          close: () => { serverSocket.closed = true; }
        };
        const serverSocket = new MockRoomSocket();
        serverSocket.send = (data: unknown) => {
          const text = typeof data === 'string' ? data : '';
          for (const fn of listeners.get('message') ?? []) fn({ data: text });
        };

        void room.joinRoom(serverSocket as unknown as WebSocket, {
          playerId,
          username,
          binary: false,
          gameId: 'bench'
        }).then(() => {
          for (const fn of listeners.get('open') ?? []) fn({});
        });
        return clientView as unknown as WebSocket;
      }
    );

    expect(benchResult.connectedClients).toBe(30);
    expect(benchResult.connectErrors).toBe(0);
    expect(benchResult.sendErrors).toBe(0);
    expect(benchResult.latency.count).toBe(90);

    for (const room of rooms.values()) {
      const snap = (await (await room.fetch(new Request('https://room.internal/state'))).json()) as {
        movementAudit: { totalViolations: number; flaggedPlayers: number };
      };
      expect(snap.movementAudit).toEqual({ totalViolations: 0, flaggedPlayers: 0 });
    }
  });
});
