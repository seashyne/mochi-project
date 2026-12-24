// End-to-end Durable Object test: a WebSocket join with a gameId must load the
// published server script, dispatch RPCs to it, and persist player data to D1.

import { describe, expect, it } from 'vitest';
import { readPublicServers } from '../src/services/gameEngagementDb';
import { GameRoomDO } from '../src/do/GameRoomDO';
import type { MochiEnv } from '../src/types/env';

const MANIFEST = JSON.stringify({
  serverScripts: [
    {
      id: 's1',
      name: 'Coins',
      enabled: true,
      code: `
        room.onPlayerAdded(function(player)
          player.data.increment("visits", 1)
        end)

        network.OnServerEvent("Claim", function(player, payload)
          local total = player.data.increment("coins", payload.amount or 1)
          network.FireClient(player.id, "Coins", total)
        end)
      `
    }
  ],
  remoteEvents: [{ name: 'Claim', direction: 'toServer' }]
});

class FakeSocket {
  public accepted = false;
  public sent: string[] = [];
  public closed = false;
  private listeners = new Map<string, Array<(event: unknown) => void>>();

  accept(): void {
    this.accepted = true;
  }

  send(data: unknown): void {
    this.sent.push(typeof data === 'string' ? data : '<binary>');
  }

  close(): void {
    this.closed = true;
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

function fakeEnv(): { env: MochiEnv; rows: Map<string, string> } {
  const rows = new Map<string, string>();
  const db = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({
        __args: args,
        first: async () =>
          sql.includes('SELECT current_version_id')
            ? { current_version_id: 'v1' }
            : { version_id: 'v1', manifest_json: MANIFEST },
        all: async () => ({
          results: Array.from(rows.entries()).map(([id, value]) => ({
            data_key: id.split(':')[2],
            value_json: value
          }))
        })
      })
    }),
    batch: async (statements: Array<{ __args: unknown[] }>) => {
      for (const statement of statements) {
        rows.set(statement.__args[0] as string, statement.__args[4] as string);
      }
      return [];
    }
  };

  return { env: { DB: db, ENVIRONMENT: 'test' } as unknown as MochiEnv, rows };
}

function fakeState(): { state: DurableObjectState; pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  const store = new Map<string, unknown>();
  const state = {
    storage: {
      get: async (key: string) => store.get(key),
      put: async (key: string, value: unknown) => {
        store.set(key, value);
      }
    },
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    }
  };
  return { state: state as unknown as DurableObjectState, pending };
}

async function join(room: GameRoomDO, playerId: string): Promise<FakeSocket> {
  const socket = new FakeSocket();
  await room.joinRoom(socket as unknown as WebSocket, {
    playerId,
    username: playerId,
    binary: false,
    gameId: 'game_1'
  });
  return socket;
}

it('delivers scripted world edits to current and late peers through the room socket', async () => {
  const { env } = fakeEnv();
  const { state } = fakeState();
  const room = new GameRoomDO(state, env);
  const author = await join(room, 'author');
  const viewer = await join(room, 'viewer');
  const send = (ws: FakeSocket, type: string, data: unknown) => ws.emit('message', { data: JSON.stringify({ type, data }) });
  const worldOps = (ws: FakeSocket) => ws.sent.map((text) => JSON.parse(text)).filter((packet) => packet.type === 'world_op');
  send(author, 'world_op', { kind: 'spawn', object: {
    id: 'inst_bridge', type: 'block', position: { x: 0, y: 4, z: 0 }, scale: { x: 4, y: 1, z: 3 }
  } });
  send(viewer, 'world_op', { kind: 'destroy', id: 'inst_bridge' });
  expect(worldOps(viewer).map((op) => op.data.kind)).toEqual(['spawn']);

  send(author, 'transform_delta', { tick: 1, entries: [{ id: 'inst_bridge', x: 4, y: 4, z: 2, ry: 0.2 }] });
  const late = await join(room, 'late');
  expect(worldOps(late)).toMatchObject([{ data: { kind: 'spawn', object: { position: { x: 4, y: 4, z: 2 } } } }]);
  send(author, 'world_op', { kind: 'destroy', id: 'inst_bridge' });
  expect(worldOps(late).map((op) => op.data.kind)).toEqual(['spawn', 'destroy']);
  expect(worldOps(await join(room, 'after'))).toEqual([]);

  send(author, 'world_op', { kind: 'spawn', object: { id: 'inst_second', type: 'block' } });
  author.emit('close', {});
  expect(worldOps(late).at(-1)?.data).toEqual({ kind: 'destroy', id: 'inst_second' });
  viewer.emit('close', {});
  late.emit('close', {});
});

function sendRpc(socket: FakeSocket, eventName: string, data: unknown): void {
  socket.emit('message', { data: JSON.stringify({ type: 'script_rpc', timestamp: 0, data: { eventName, data } }) });
}

describe('GameRoomDO server scripting', () => {
  it('loads the published script on the first join', async () => {
    const { env } = fakeEnv();
    const { state } = fakeState();
    const room = new GameRoomDO(state, env);

    await join(room, 'p1');

    const snapshot = (await (await room.fetch(new Request('https://room.internal/state'))).json()) as {
      scriptLoaded: boolean;
      scriptVersionId: string | null;
      gameId: string | null;
      activePlayers: number;
    };
    expect(snapshot.scriptLoaded).toBe(true);
    expect(snapshot.scriptVersionId).toBe('v1');
    expect(snapshot.gameId).toBe('game_1');
    expect(snapshot.activePlayers).toBe(1);
  });

  it('dispatches a client RPC into the script and replies to that client', async () => {
    const { env } = fakeEnv();
    const { state } = fakeState();
    const room = new GameRoomDO(state, env);
    const socket = await join(room, 'p1');
    socket.sent.length = 0;

    sendRpc(socket, 'Claim', { amount: 3 });

    const reply = socket.sent.map((entry) => JSON.parse(entry)).find((entry) => entry.type === 'script_rpc');
    expect(reply?.data).toEqual({ eventName: 'Coins', data: 3 });
  });

  it('persists player data and restores it for a returning player', async () => {
    const { env, rows } = fakeEnv();
    const first = fakeState();
    const room = new GameRoomDO(first.state, env);
    const socket = await join(room, 'p1');

    sendRpc(socket, 'Claim', { amount: 5 });
    sendRpc(socket, 'Claim', { amount: 7 });
    socket.emit('close', {});
    await Promise.all(first.pending);

    expect(rows.get('game_1:p1:coins')).toBe('12');
    expect(rows.get('game_1:p1:visits')).toBe('1');

    // A brand-new room instance (simulating a fresh DO) reads the stored value.
    const second = fakeState();
    const nextRoom = new GameRoomDO(second.state, env);
    const returning = await join(nextRoom, 'p1');
    returning.sent.length = 0;

    sendRpc(returning, 'Claim', { amount: 1 });
    const reply = returning.sent
      .map((entry) => JSON.parse(entry))
      .find((entry) => entry.type === 'script_rpc');
    expect(reply?.data).toEqual({ eventName: 'Coins', data: 13 });
  });

  it('ignores undeclared remote events', async () => {
    const { env } = fakeEnv();
    const { state } = fakeState();
    const room = new GameRoomDO(state, env);
    const socket = await join(room, 'p1');
    socket.sent.length = 0;

    sendRpc(socket, 'NotDeclared', {});

    expect(socket.sent.some((entry) => entry.includes('script_rpc'))).toBe(false);
  });
});

describe('Game profile live population', () => {
  it('tracks real room joins and leaves across tabs and overflow without counting private rooms', async () => {
    const { env } = fakeEnv();
    const rooms = new Map<string, GameRoomDO>();
    const get = (key: string) => {
      if (!rooms.has(key)) rooms.set(key, new GameRoomDO(fakeState().state, env));
      return rooms.get(key)!;
    };
    env.GAME_ROOM = { idFromName: (name: string) => name, get } as unknown as DurableObjectNamespace;
    const snapshot = () => readPublicServers(env, 'room_valley');
    expect((await snapshot()).activePlayers).toBe(0);
    await join(get('room_valley_private'), 'invitee');
    const first = await join(get('room_valley#0'), 'p1');
    const otherTab = await join(get('room_valley#0'), 'p1');
    const overflow = await join(get('room_valley#8'), 'p1');
    const second = await join(get('room_valley#8'), 'p2');
    expect((await snapshot()).activePlayers).toBe(2);
    first.emit('close', {});
    overflow.emit('close', {});
    expect((await snapshot()).activePlayers).toBe(2);
    otherTab.emit('close', {});
    expect((await snapshot()).activePlayers).toBe(1);
    second.emit('close', {});
    expect((await snapshot()).activePlayers).toBe(0);
  });

  it('counts the whole roster before limiting visible names and distinguishes missing telemetry from zero', async () => {
    const { env } = fakeEnv();
    expect((await readPublicServers(env, 'room_valley')).activePlayers).toBeNull();
    const players = Array.from({ length: 14 }, (_, i) => ({ id: String(i), username: 'name' + i }));
    let broken = false;
    env.GAME_ROOM = {
      idFromName: (name: string) => name,
      get: (name: string) => ({
        fetch: async () => {
          if (name.endsWith('#2') && broken) throw new Error('unavailable');
          const roster = name.endsWith('#1') ? players : [];
          return Response.json({ activePlayers: roster.length, players: roster });
        }
      })
    } as unknown as DurableObjectNamespace;
    const snapshot = await readPublicServers(env, 'room_valley');
    expect(snapshot.activePlayers).toBe(14);
    expect(snapshot.servers[1].players).toHaveLength(12);
    broken = true;
    expect((await readPublicServers(env, 'room_valley')).activePlayers).toBeNull();
    broken = false;
    env.DEDICATED_SERVER_URL = 'https://region.example';
    expect((await readPublicServers(env, 'room_valley', 40)).activePlayers).toBeNull();
  });
});
