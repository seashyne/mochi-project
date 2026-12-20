// M30 Cloud tests: GamePass/DevProduct billing + 70/30 revenue split,
// OrderedDataStore, cross-shard MessagingService, TeleportService & Private Servers,
// plus ServerLuaRuntime M30 platform services.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { ServerLuaRuntime } from '../src/services/serverLua';
import { RoomPlatformBridge, createRoomPlatformHost } from '../src/do/roomPlatformBridge';
import type { MochiEnv } from '../src/types/env';

function createM30MockDb(): D1Database {
  const games = [
    { id: 'g1', slug: 'neon-obby', title: 'Neon Obby', creator_id: 'u1', status: 'published', play_count: 10, created_at: '2026-11-01', updated_at: '2026-11-01' },
    { id: 'g2', slug: 'dungeon-boss', title: 'Boss Arena', creator_id: 'u1', status: 'published', play_count: 2, created_at: '2026-11-02', updated_at: '2026-11-02' }
  ];
  const wallets = new Map<string, { user_id: string; balance: number; earned_balance: number; updated_at: string }>([
    ['u1', { user_id: 'u1', balance: 50, earned_balance: 0, updated_at: '2026-11-01' }],
    ['u2', { user_id: 'u2', balance: 500, earned_balance: 0, updated_at: '2026-11-01' }]
  ]);
  const products: Array<Record<string, unknown>> = [];
  const purchases: Array<Record<string, unknown>> = [];
  const ordered = new Map<string, { game_id: string; store_name: string; entry_key: string; score: number; updated_at: string }>();
  const messages: Array<{ id: string; game_id: string; topic: string; payload_json: string; sender_shard: string; created_at: string; expires_at: string }> = [];
  const privateServers: Array<Record<string, unknown>> = [];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM games g') && q.includes('WHERE g.id = ? OR g.slug = ?')) {
      const target = String(args[0]);
      const match = games.find((g) => g.id === target || g.slug === target);
      return { results: match ? [match] : [] };
    }
    if (q.startsWith('SELECT * FROM wallets WHERE user_id = ?')) {
      const w = wallets.get(String(args[0]));
      return { results: w ? [w] : [] };
    }
    if (q.startsWith('INSERT OR IGNORE INTO wallets')) {
      const w = { user_id: String(args[0]), balance: Number(args[1]), earned_balance: 0, updated_at: String(args[3]) };
      wallets.set(w.user_id, w);
      return { results: [] };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance + ?')) {
      const uid = String(args[5]);
      const prev = wallets.get(uid)!;
      wallets.set(uid, {
        user_id: uid,
        balance: prev.balance + Number(args[0]),
        earned_balance: prev.earned_balance + Number(args[3]),
        updated_at: String(args[4])
      });
      return { results: [] };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance - ?')) {
      const uid = String(args[5]);
      const prev = wallets.get(uid)!;
      if (prev.balance < Number(args[6])) return { results: [], changes: 0 };
      wallets.set(uid, {
        user_id: uid,
        balance: prev.balance - Number(args[0]),
        earned_balance: Math.max(0, prev.earned_balance - Number(args[3])),
        updated_at: String(args[4])
      });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('UPDATE wallets SET balance = ?, earned_balance = ?')) {
      const uid = String(args[3]);
      const prev = wallets.get(uid)!;
      wallets.set(uid, { user_id: uid, balance: Number(args[0]), earned_balance: Number(args[1]), updated_at: String(args[2]) || prev.updated_at });
      return { results: [] };
    }
    if (q.startsWith('UPDATE wallets SET balance = ?, updated_at = ?')) {
      const uid = String(args[2]);
      const prev = wallets.get(uid)!;
      wallets.set(uid, { ...prev, balance: Number(args[0]), updated_at: String(args[1]) });
      return { results: [] };
    }
    if (q.startsWith('SELECT DISTINCT product_id FROM game_product_purchases')) {
      const [uid, gid] = [String(args[0]), String(args[1])];
      const set = new Set<string>();
      for (const p of purchases) if (p.buyer_id === uid && p.game_id === gid && p.product_type === 'gamepass') set.add(String(p.product_id));
      return { results: Array.from(set).map((product_id) => ({ product_id })) };
    }
    if (q.includes('FROM game_products WHERE game_id = ?')) {
      return { results: products.filter((p) => p.game_id === String(args[0]) && p.active === 1) };
    }
    if (q.includes('FROM game_products WHERE id = ?')) {
      const match = products.find((p) => p.id === String(args[0]) && p.active === 1);
      return { results: match ? [match] : [] };
    }
    if (q.startsWith('INSERT INTO game_products')) {
      products.push({
        id: args[0], game_id: args[1], creator_id: args[2], product_type: args[3], name: args[4],
        description: args[5], price_coins: args[6], icon: args[7], active: 1, sales_count: 0, created_at: args[8], updated_at: args[9]
      });
      return { results: [] };
    }
    if (q.startsWith('SELECT id FROM game_product_purchases WHERE buyer_id = ?')) {
      const match = purchases.find((p) => p.buyer_id === String(args[0]) && p.product_id === String(args[1]));
      return { results: match ? [{ id: match.id }] : [] };
    }
    if (q.startsWith('INSERT INTO game_product_purchases')) {
      purchases.push({
        id: args[0], product_id: args[1], game_id: args[2], buyer_id: args[3], creator_id: args[4],
        product_type: args[5], price_coins: Number(args[6]), creator_payout: Number(args[7]), platform_fee: Number(args[8]), created_at: args[9]
      });
      return { results: [] };
    }
    if (q.startsWith('UPDATE game_products SET sales_count')) {
      const p = products.find((x) => x.id === String(args[1]));
      if (p) p.sales_count = Number(p.sales_count) + 1;
      return { results: [] };
    }
    if (q.includes('FROM game_product_purchases WHERE creator_id = ? GROUP BY game_id')) {
      const cid = String(args[0]);
      const byGame = new Map<string, { game_id: string; sales_count: number; gross_coins: number; creator_payout: number }>();
      for (const p of purchases) {
        if (p.creator_id !== cid) continue;
        const gid = String(p.game_id);
        const cur = byGame.get(gid) ?? { game_id: gid, sales_count: 0, gross_coins: 0, creator_payout: 0 };
        cur.sales_count++; cur.gross_coins += Number(p.price_coins); cur.creator_payout += Number(p.creator_payout);
        byGame.set(gid, cur);
      }
      return { results: Array.from(byGame.values()) };
    }
    if (q.includes('FROM game_product_purchases WHERE creator_id = ? ORDER BY')) {
      return { results: purchases.filter((p) => p.creator_id === String(args[0])) };
    }
    if (q.startsWith('INSERT INTO ordered_datastore_entries')) {
      ordered.set(String(args[0]), { game_id: String(args[1]), store_name: String(args[2]), entry_key: String(args[3]), score: Number(args[4]), updated_at: String(args[5]) });
      return { results: [] };
    }
    if (q.startsWith('SELECT score FROM ordered_datastore_entries')) {
      const row = ordered.get(`${args[0]}:${args[1]}:${args[2]}`);
      return { results: row ? [{ score: row.score }] : [] };
    }
    if (q.includes('FROM ordered_datastore_entries WHERE')) {
      const asc = q.includes('ORDER BY score ASC');
      const rows = Array.from(ordered.values())
        .filter((r) => r.game_id === String(args[0]) && r.store_name === String(args[1]))
        .sort((a, b) => (asc ? a.score - b.score : b.score - a.score));
      return { results: rows };
    }
    if (q.startsWith('INSERT INTO cross_shard_messages')) {
      messages.push({ id: String(args[0]), game_id: String(args[1]), topic: String(args[2]), payload_json: String(args[3]), sender_shard: String(args[4]), created_at: String(args[5]), expires_at: String(args[6]) });
      return { results: [] };
    }
    if (q.includes('FROM cross_shard_messages')) {
      return { results: messages.filter((m) => m.game_id === String(args[0]) && m.topic === String(args[1])) };
    }
    if (q.startsWith('INSERT INTO private_servers')) {
      privateServers.push({ id: args[0], game_id: args[1], owner_id: args[2], access_code: args[3], name: args[4], max_players: args[5], active: 1, created_at: args[6] });
      return { results: [] };
    }
    if (q.includes('FROM private_servers WHERE access_code = ?')) {
      const match = privateServers.find((s) => s.access_code === String(args[0]) && s.active === 1);
      return { results: match ? [match] : [] };
    }
    if (q.includes('FROM private_servers WHERE game_id = ?')) {
      return { results: privateServers.filter((s) => s.game_id === String(args[0]) && s.owner_id === String(args[1])) };
    }
    return { results: [] };
  };

  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...b: unknown[]) { args = b; return stmt; },
        async all<T>() { return exec(sql, args) as D1Result<T>; },
        async first<T>() { return ((exec(sql, args).results || [])[0] ?? null) as T | null; },
        async run() { exec(sql, args); return { success: true }; }
      };
      return stmt;
    }
  } as unknown as D1Database;
}

describe('M30 Creator Economy, Global Stores & Teleport API', () => {
  it('supports GamePasses/DevProducts with 70/30 split, OrderedDataStore, MessagingService & TeleportService', async () => {
    const db = createM30MockDb();
    const env = {
      DB: db, ASSETS: {} as R2Bucket, GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://tonnam.online', API_HOSTNAME: 'api.tonnam.online',
      PUBLIC_ASSETS_URL: 'https://assets.tonnam.online', JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    } as MochiEnv;
    const creatorToken = await signToken({ id: 'u1', username: 'alice', email: 'alice@mochi.local', role: 'creator' }, env.JWT_SECRET!);
    const buyerToken = await signToken({ id: 'u2', username: 'bob', email: 'bob@mochi.local', role: 'user' }, env.JWT_SECRET!);

    // 1. GamePass + DevProduct + 85/15 Revenue Split (lower cut than Roblox's 70/30)
    const createPassRes = await app.request('/api/v1/billing/games/neon-obby/products', {
      method: 'POST', headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ productType: 'gamepass', name: 'VIP Coil', priceCoins: 100 })
    }, env);
    expect(createPassRes.status).toBe(201);
    const { product: pass } = await createPassRes.json() as { product: { id: string } };

    const buyPassRes = await app.request(`/api/v1/billing/products/${pass.id}/buy`, {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}` }
    }, env);
    expect(buyPassRes.status).toBe(200);
    const buyJson = await buyPassRes.json() as { receipt: { creatorPayout: number; platformFee: number }; balance: number; ownedPassIds: string[] };
    expect(buyJson.receipt).toMatchObject({ creatorPayout: 85, platformFee: 15 });
    expect(buyJson.balance).toBe(400);
    expect(buyJson.ownedPassIds).toContain(pass.id);

    const dupBuyRes = await app.request(`/api/v1/billing/products/${pass.id}/buy`, {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}` }
    }, env);
    expect(dupBuyRes.status).toBe(409);

    const revRes = await app.request('/api/v1/billing/creator/revenue', { headers: { Authorization: `Bearer ${creatorToken}` } }, env);
    expect(await revRes.json()).toMatchObject({ summary: { totalGrossCoins: 100, totalCreatorPayout: 85, totalSales: 1 } });

    // 2. OrderedDataStore & MessagingService
    await app.request('/api/v1/stores/g1/ordered/global_wins', {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'u2', value: 15 })
    }, env);
    await app.request('/api/v1/stores/g1/ordered/global_wins', {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'u2', increment: 5 })
    }, env);
    const sortedRes = await app.request('/api/v1/stores/g1/ordered/global_wins?limit=10', {}, env);
    expect(await sortedRes.json()).toMatchObject({ entries: [{ key: 'u2', value: 20 }] });

    await app.request('/api/v1/stores/g1/messaging/boss_alert', {
      method: 'POST', headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload: { boss: 'Mech' }, senderShard: 'shard:0' })
    }, env);
    const msgRes = await app.request('/api/v1/stores/g1/messaging/boss_alert', {}, env);
    const msgJson = await msgRes.json() as { messages: Array<{ payload: { boss: string } }> };
    expect(msgJson.messages[0].payload.boss).toBe('Mech');

    // 3. Private Servers & Signed Cross-Game Teleport Ticket
    const srvRes = await app.request('/api/v1/teleport/reserve', {
      method: 'POST', headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'dungeon-boss', name: 'Guild VIP' })
    }, env);
    expect(srvRes.status).toBe(201);
    const { server } = await srvRes.json() as { server: { accessCode: string; roomId: string } };

    const ticketRes = await app.request('/api/v1/teleport/ticket', {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetGameId: 'dungeon-boss', accessCode: server.accessCode, teleportData: { party: 'alpha' } })
    }, env);
    expect(ticketRes.status).toBe(200);
    const { ticket, roomId } = await ticketRes.json() as { ticket: string; roomId: string };
    expect(roomId).toBe(server.roomId);

    const verifyRes = await app.request('/api/v1/teleport/verify', {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket })
    }, env);
    expect(await verifyRes.json()).toMatchObject({ success: true, targetGameId: 'g2', teleportData: { party: 'alpha' } });

    const wrongUserVerify = await app.request('/api/v1/teleport/verify', {
      method: 'POST', headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket })
    }, env);
    expect(wrongUserVerify.status).toBe(403);
  });

  it('exposes BillingService, OrderedDataStore, MessagingService & TeleportService in ServerLuaRuntime', async () => {
    const db = createM30MockDb();
    const bridge = new RoomPlatformBridge(db, 'g1', (t) => { void t; }, 'shard:0');
    bridge.grantLocalPass('u2', 'vip_1');
    const fired: Array<{ pid: string; ev: string; data: unknown }> = [];
    const host = createRoomPlatformHost(() => bridge, (pid, ev, data) => fired.push({ pid, ev, data }));
    const rt = new ServerLuaRuntime({ platform: host });
    const loaded = await rt.loadScript(`
      local lb = DataStoreService:GetOrderedDataStore("wins")
      lb:IncrementAsync("u2", 5)
      local got = ""
      MessagingService:SubscribeAsync("alert", function(m) got = m.Data.text end)
      MessagingService:PublishAsync("alert", { text = "go" })
      local owns = BillingService:UserOwnsGamePassAsync("u2", "vip_1")
      if owns and got == "go" then
        TeleportService:TeleportToPrivateServer("g2", "vip_abc", "u2", { floor = 2 })
      end
    `);
    expect(loaded.success).toBe(true);
    expect(bridge.orderedGetSorted('wins', false, 10)).toEqual([{ key: 'u2', value: 5 }]);
    expect(fired.some((f) => f.ev === '__mochi_teleport' && (f.data as { targetGameId: string }).targetGameId === 'g2')).toBe(true);
  });
});
