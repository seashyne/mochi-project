// M30 frontend tests: client Lua BillingService/OrderedDataStore/MessagingService/TeleportService,
// private room WebSocket URL, and GameDetailPage Store/Leaderboard/PrivateServers rendering.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRoomWebSocketUrl, readAccessCodeParam } from '../src/api/rooms';
import { createClientPlatformServices } from '../src/engine/runtime/luaPlatformApi';
import { I18nProvider } from '../src/i18n/context';
import { GameDetailPage } from '../src/components/games/GameDetailPage';
import type { GameSummary } from '../src/api/types';

vi.mock('../src/store/useAuthStore', () => ({
  useAuthStore: (sel: (s: { token: string; user: { id: string; role: string }; updateUser: () => void }) => unknown) =>
    sel({ token: 'tok', user: { id: 'u1', role: 'creator' }, updateUser: () => {} })
}));

const sampleGame: GameSummary = {
  id: 'g1',
  slug: 'neon-obby',
  title: 'Neon Obby',
  description: 'Run & jump',
  creatorId: 'u1',
  creatorName: 'alice',
  status: 'published',
  playCount: 42,
  thumbnailUrl: null
};

describe('M30 Client Platform Services, Private Servers & Game Store UI', () => {
  it('builds WebSocket URL with private server accessCode and reads query param', () => {
    const url = getRoomWebSocketUrl('room_neon-obby', 'tok', 'u2', 'https://api.tonnam.online', true, 'g1', undefined, 'vip_abc123');
    expect(url).toContain('accessCode=vip_abc123');
    expect(readAccessCodeParam('?accessCode=vip_abc123')).toBe('vip_abc123');
    expect(readAccessCodeParam('?shard=2')).toBeUndefined();
  });

  it('provides BillingService, OrderedDataStore, MessagingService & TeleportService in Lua runtime', () => {
    const prompted: string[] = [];
    const ordered: Array<{ k: string; v: number }> = [];
    const teleports: Array<{ id: string; code?: string | null; data?: unknown }> = [];
    const recv: unknown[] = [];

    const m30 = createClientPlatformServices(() => ({
      getGameId: () => 'g1',
      getToken: () => 'tok',
      getOwnedPassIds: () => new Set(['pass_vip']),
      getTeleportData: () => ({ stage: 3 }),
      onPromptPurchase: (req) => prompted.push(req.productId),
      onTeleportRequest: (req) => teleports.push({ id: req.targetGameId, code: req.accessCode, data: req.data }),
      onOrderedSet: (_s, k, v) => ordered.push({ k, v })
    }));

    expect(m30.billingService.UserOwnsGamePassAsync('u2', 'pass_vip')).toBe(true);
    expect(m30.billingService.UserOwnsGamePassAsync('u2', 'pass_other')).toBe(false);
    m30.billingService.PromptGamePassPurchase('u2', 'pass_other');
    expect(prompted).toEqual(['pass_other']);

    const store = m30.dataStoreService.GetOrderedDataStore('wins');
    store.SetAsync('alice', 10);
    store.IncrementAsync('alice', 5);
    expect(ordered).toEqual([{ k: 'alice', v: 10 }]);
    expect(store.GetSortedAsync(false, 5)).toEqual([{ key: 'alice', value: 15 }]);

    m30.messagingService.SubscribeAsync('boss', (m) => recv.push(m.Data));
    m30.messagingService.PublishAsync('boss', { wave: 4 });
    expect(recv).toEqual([{ wave: 4 }]);

    m30.teleportService.TeleportToPrivateServer('g2', 'vip_xyz', ['u2'], { from: 'g1' });
    expect(teleports[0]).toMatchObject({ id: 'g2', code: 'vip_xyz', data: { from: 'g1' } });
    expect(m30.teleportService.GetLocalPlayerTeleportData()).toEqual({ stage: 3 });
  });

  it('renders Store & Leaderboard tabs on GameDetailPage without runtime errors', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <GameDetailPage game={sampleGame} onBack={() => {}} onPlayGame={() => {}} />
      </I18nProvider>
    );
    expect(html).toContain('Passes &amp; Store');
    expect(html).toContain('Leaderboard');
  });
});
