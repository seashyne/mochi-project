// M28 cloud room protocol tests: leaderstats clamping/sync, targeted WebRTC
// voice_signal forwarding, and voice_state presence broadcasts.

import { describe, expect, it, vi } from 'vitest';
import { handleRoomMessage, type RoomSession } from '../src/do/roomMessages';
import { ScoreGuard } from '../src/do/scoreGuard';
import { SpawnBudget } from '../src/do/worldOpValidation';
import { OwnershipTable } from '../src/do/roomOwnership';
import { InterestIndex } from '../src/do/roomInterest';
import { RoomRateLimiter } from '../src/services/roomRateLimiter';
import type { PlayerPresence, RoomEvent } from '../src/types/api';

function setupRoom() {
  const broadcast: RoomEvent[] = [];
  const direct = new Map<string, RoomEvent[]>();
  const players = new Map<string, PlayerPresence>([
    ['p1', { id: 'p1', username: 'Alice', joinedAt: 1 }],
    ['p2', { id: 'p2', username: 'Bob', joinedAt: 2 }]
  ]);
  const context = {
    players,
    rateLimiter: new RoomRateLimiter(),
    luaRuntime: {} as never,
    ownership: new OwnershipTable(),
    spawnBudget: new SpawnBudget(10, 4),
    scoreGuard: new ScoreGuard({ maxValue: 1000, maxGainPerSecond: 100, keys: ['leaderstats', 'score'] }),
    interest: new InterestIndex(),
    spawnPoints: [],
    sendToPlayer: vi.fn((targetId: string, event: RoomEvent) => {
      const list = direct.get(targetId) ?? [];
      list.push(event);
      direct.set(targetId, list);
    }),
    nextTick: () => 1,
    broadcast: (event: RoomEvent) => broadcast.push(event),
    broadcastFrom: vi.fn(),
    broadcastPlayerState: vi.fn(),
    sendTo: vi.fn(),
    close: vi.fn()
  };
  const session: RoomSession = { playerId: 'p1', username: 'Alice', binary: false, ws: {} as WebSocket };
  const send = (event: RoomEvent) => handleRoomMessage(context as never, session, event);
  return { broadcast, direct, players, send, context };
}

describe('M28 GameRoomDO leaderstats & voice signaling', () => {
  it('sanitizes and clamps cheated leaderstats before saving onto PlayerPresence', () => {
    const { broadcast, players, send } = setupRoom();
    send({
      type: 'leaderstats',
      senderId: 'p1',
      data: {
        stats: {
          Coins: 5_000_000,
          Wins: -42,
          Rank: 'A'.repeat(50),
          Extra1: 1,
          Extra2: 2,
          Extra3: 3,
          Extra4: 4,
          Extra5: 5,
          Extra6: 6
        }
      }
    });

    expect(broadcast).toHaveLength(1);
    expect(broadcast[0].type).toBe('leaderstats');
    const saved = players.get('p1')?.stats ?? {};
    expect(Object.keys(saved)).toHaveLength(8);
    expect(saved.Coins).toBe(1000);
    expect(saved.Wins).toBe(0);
    expect((saved.Rank as string).length).toBe(24);
  });

  it('relays voice_signal only to the named peer and blocks unknown/self targets', () => {
    const { broadcast, direct, send } = setupRoom();
    send({
      type: 'voice_signal',
      data: { targetPlayerId: 'p2', signalType: 'offer', sdp: { type: 'offer', sdp: 'v=0...' } }
    });
    send({
      type: 'voice_signal',
      data: { targetPlayerId: 'p1', signalType: 'offer', sdp: { type: 'offer', sdp: 'self' } }
    });
    send({
      type: 'voice_signal',
      data: { targetPlayerId: 'ghost', signalType: 'offer', sdp: { type: 'offer', sdp: 'ghost' } }
    });

    expect(broadcast).toHaveLength(0);
    expect(direct.get('p2')).toHaveLength(1);
    expect((direct.get('p2')?.[0].data as { fromPlayerId: string }).fromPlayerId).toBe('p1');
    expect(direct.get('p1')).toBeUndefined();
    expect(direct.get('ghost')).toBeUndefined();
  });

  it('tracks and broadcasts voice_state onto PlayerPresence', () => {
    const { broadcast, players, send } = setupRoom();
    send({ type: 'voice_state', data: { muted: false, speaking: true, enabled: true } });

    expect(players.get('p1')?.voiceMuted).toBe(false);
    expect(players.get('p1')?.voiceActive).toBe(true);
    expect(broadcast[0]).toMatchObject({
      type: 'voice_state',
      senderId: 'p1',
      data: { playerId: 'p1', muted: false, speaking: true, enabled: true }
    });

    send({ type: 'voice_state', data: { muted: true, speaking: true, enabled: true } });
    expect(players.get('p1')?.voiceMuted).toBe(true);
    expect(players.get('p1')?.voiceActive).toBe(false);
    expect((broadcast[1].data as { speaking: boolean }).speaking).toBe(false);
  });
});
