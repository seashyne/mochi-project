// Tests for Creator Monetization CRUD (manage/edit/pause/resume GamePasses & DevProducts)
// and aggregated Creator Analytics Dashboard API (/api/v1/billing/creator/analytics).

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';

function createMonetizationMockDb(): D1Database {
  const today = new Date().toISOString();
  const games = [
    { id: 'g1', slug: 'sky-obby', title: 'Sky Obby', creator_id: 'u1', status: 'published', play_count: 120, created_at: today, updated_at: today }
  ];
  const wallets = new Map<string, { user_id: string; balance: number; earned_balance: number; earned_pending: number; purchased_balance: number; promo_balance: number; updated_at: string }>([
    ['u1', { user_id: 'u1', balance: 500, earned_balance: 340, earned_pending: 85, purchased_balance: 75, promo_balance: 0, updated_at: today }],
    ['u2', { user_id: 'u2', balance: 1000, earned_balance: 0, earned_pending: 0, purchased_balance: 1000, promo_balance: 0, updated_at: today }]
  ]);
  const products: Array<Record<string, unknown>> = [];
  const purchases: Array<Record<string, unknown>> = [];
  const telemetry = [
    { game_id: 'g1', kind: 'fps', payload_json: JSON.stringify({ fps: 60 }) },
    { game_id: 'sky-obby', kind: 'fps', payload_json: JSON.stringify({ fps: 54 }) },
    { game_id: 'g1', kind: 'session_end', payload_json: JSON.stringify({ seconds: 180 }) },
    { game_id: 'g1', kind: 'session_end', payload_json: JSON.stringify({ seconds: 60 }) },
    { game_id: 'g1', kind: 'crash', payload_json: JSON.stringify({ message: 'nil value' }) }
  ];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM games g') && q.includes('WHERE g.id = ? OR g.slug = ?')) {
      const target = String(args[0]);
      const match = games.find((g) => g.id === target || g.slug === target);
      return { results: match ? [match] : [] };
    }
    if (q.startsWith('SELECT id, slug, title, status, play_count FROM games WHERE creator_id = ?')) {
      return { results: games.filter((g) => g.creator_id === String(args[0])) };
    }
    if (q.includes('FROM wallets WHERE user_id = ?')) {
      const w = wallets.get(String(args[0]));
      return { results: w ? [w] : [] };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance - ?')) {
      const uid = String(args[5]);
      const prev = wallets.get(uid)!;
      wallets.set(uid, { ...prev, balance: prev.balance - Number(args[0]) });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance + ?')) {
      const uid = String(args[5]);
      const prev = wallets.get(uid)!;
      wallets.set(uid, { ...prev, balance: prev.balance + Number(args[0]), earned_balance: prev.earned_balance + Number(args[3]) });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('INSERT INTO game_products')) {
      products.push({
        id: args[0], game_id: args[1], creator_id: args[2], product_type: args[3], name: args[4],
        description: args[5], price_coins: args[6], icon: args[7], active: 1, sales_count: 0, created_at: args[8], updated_at: args[9]
      });
      return { results: [] };
    }
    if (q.startsWith('UPDATE game_products SET name = ?, description = ?, price_coins = ?, icon = ?, active = ?')) {
      const p = products.find((x) => x.id === String(args[6]));
      if (p) {
        p.name = args[0]; p.description = args[1]; p.price_coins = args[2];
        p.icon = args[3]; p.active = args[4]; p.updated_at = args[5];
      }
      return { results: [] };
    }
    if (q.startsWith('UPDATE game_products SET sales_count')) {
      const p = products.find((x) => x.id === String(args[1]));
      if (p) p.sales_count = Number(p.sales_count) + 1;
      return { results: [] };
    }
    if (q.includes('FROM game_products WHERE game_id = ? AND active = 1')) {
      return { results: products.filter((p) => p.game_id === String(args[0]) && Number(p.active) === 1) };
    }
    if (q.includes('FROM game_products WHERE game_id = ? ORDER BY active DESC')) {
      return { results: products.filter((p) => p.game_id === String(args[0])) };
    }
    if (q.includes('FROM game_products WHERE id = ? AND active = 1')) {
      const match = products.find((p) => p.id === String(args[0]) && Number(p.active) === 1);
      return { results: match ? [match] : [] };
    }
    if (q.includes('FROM game_products WHERE id = ? LIMIT 1')) {
      const match = products.find((p) => p.id === String(args[0]));
      return { results: match ? [match] : [] };
    }
    if (q.startsWith('SELECT id, game_id, name FROM game_products WHERE creator_id = ?')) {
      return { results: products.filter((p) => p.creator_id === String(args[0])) };
    }
    if (q.startsWith('SELECT DISTINCT product_id FROM game_product_purchases')) {
      return { results: purchases.filter((p) => p.buyer_id === String(args[0]) && p.game_id === String(args[1]) && p.product_type === 'gamepass').map((p) => ({ product_id: p.product_id })) };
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
    if (q.includes('FROM game_product_purchases WHERE creator_id = ? ORDER BY created_at DESC')) {
      return { results: purchases.filter((p) => p.creator_id === String(args[0])) };
    }
    if (q.includes('FROM telemetry_events WHERE game_id IN')) {
      const set = new Set(args.map(String));
      return { results: telemetry.filter((t) => set.has(t.game_id)) };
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

describe('Creator Monetization CRUD & Analytics Dashboard API', () => {
  it('supports creating, editing, pausing/resuming products and aggregates creator analytics', async () => {
    const db = createMonetizationMockDb();
    const env = {
      DB: db, ASSETS: {} as R2Bucket, GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://tonnam.online', API_HOSTNAME: 'api.tonnam.online',
      PUBLIC_ASSETS_URL: 'https://assets.tonnam.online', JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    } as MochiEnv;
    const creatorToken = await signToken({ id: 'u1', username: 'creator1', email: 'c@mochi.local', role: 'creator' }, env.JWT_SECRET!);
    const buyerToken = await signToken({ id: 'u2', username: 'player2', email: 'p@mochi.local', role: 'user' }, env.JWT_SECRET!);

    // 1. Create a GamePass
    const createRes = await app.request('/api/v1/billing/games/sky-obby/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ productType: 'gamepass', name: 'VIP Wings', description: 'Fly faster', priceCoins: 200, icon: 'crown' })
    }, env);
    expect(createRes.status).toBe(201);
    const { product } = (await createRes.json()) as { product: { id: string } };

    // 2. Non-owner cannot manage or patch
    const forbiddenManage = await app.request('/api/v1/billing/games/sky-obby/products/manage', {
      headers: { Authorization: `Bearer ${buyerToken}` }
    }, env);
    expect(forbiddenManage.status).toBe(403);

    const forbiddenPatch = await app.request(`/api/v1/billing/products/${product.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ priceCoins: 1 })
    }, env);
    expect(forbiddenPatch.status).toBe(403);

    // 3. Creator edits price & pauses item
    const patchRes = await app.request(`/api/v1/billing/products/${product.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Golden VIP Wings', priceCoins: 100, icon: 'rocket', active: false })
    }, env);
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toMatchObject({
      success: true,
      product: { name: 'Golden VIP Wings', priceCoins: 100, icon: 'rocket', active: false }
    });

    // Public list hides paused item, while creator manage endpoint still shows it
    const publicHidden = await app.request('/api/v1/billing/games/sky-obby/products', {}, env);
    expect(((await publicHidden.json()) as { products: unknown[] }).products).toHaveLength(0);

    const creatorList = await app.request('/api/v1/billing/games/sky-obby/products/manage', {
      headers: { Authorization: `Bearer ${creatorToken}` }
    }, env);
    expect(creatorList.status).toBe(200);
    expect(((await creatorList.json()) as { products: Array<{ active: boolean }> }).products[0].active).toBe(false);

    // 4. Resume item and buy it
    const resumeRes = await app.request(`/api/v1/billing/products/${product.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: true })
    }, env);
    expect(resumeRes.status).toBe(200);

    const buyRes = await app.request(`/api/v1/billing/products/${product.id}/buy`, {
      method: 'POST', headers: { Authorization: `Bearer ${buyerToken}` }
    }, env);
    expect(buyRes.status).toBe(200);

    // 5. Fetch aggregated Creator Analytics Dashboard
    const analyticsRes = await app.request('/api/v1/billing/creator/analytics?days=14', {
      headers: { Authorization: `Bearer ${creatorToken}` }
    }, env);
    expect(analyticsRes.status).toBe(200);
    const { analytics } = (await analyticsRes.json()) as {
      analytics: {
        creatorSharePercent: number;
        wallet: { earnedBalance: number; earnedPending: number };
        totals: { totalPlays: number; totalSessions: number; avgFps: number; avgSessionSeconds: number; totalCrashes: number; totalGrossCoins: number; totalCreatorPayout: number; totalSales: number };
        dailySeries: Array<{ date: string; salesCount: number }>;
        games: Array<{ title: string; productCount: number; salesCount: number }>;
        recentSales: Array<{ productName: string; gameTitle: string; creatorPayout: number }>;
      };
    };

    expect(analytics.creatorSharePercent).toBe(85);
    expect(analytics.wallet.earnedPending).toBe(85);
    expect(analytics.totals).toMatchObject({
      totalPlays: 120,
      totalSessions: 2,
      avgFps: 57,
      avgSessionSeconds: 120,
      totalCrashes: 1,
      totalGrossCoins: 100,
      totalCreatorPayout: 85,
      totalSales: 1
    });
    expect(analytics.dailySeries).toHaveLength(14);
    expect(analytics.games[0]).toMatchObject({ title: 'Sky Obby', productCount: 1, salesCount: 1 });
    expect(analytics.recentSales[0]).toMatchObject({
      productName: 'Golden VIP Wings',
      gameTitle: 'Sky Obby',
      creatorPayout: 85
    });
  });
});
