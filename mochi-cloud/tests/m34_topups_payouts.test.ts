// M34 Cloud tests: Coin pack top-up checkout, HMAC webhook verification,
// idempotent wallet crediting, sandbox production gate, and creator DevEx payouts.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';

function createM34MockDb(): D1Database {
  const users = new Map<string, { id: string; username: string; email: string; role: string; is_banned: number }>([
    ['u_buyer', { id: 'u_buyer', username: 'buyer', email: 'b@mochi.test', role: 'player', is_banned: 0 }],
    ['u_creator', { id: 'u_creator', username: 'maker', email: 'm@mochi.test', role: 'creator', is_banned: 0 }],
    ['u_admin', { id: 'u_admin', username: 'mod', email: 'a@mochi.test', role: 'admin', is_banned: 0 }]
  ]);
  const wallets = new Map<string, { user_id: string; balance: number; promo_balance: number; purchased_balance: number; earned_balance: number; updated_at: string }>([
    ['u_buyer', { user_id: 'u_buyer', balance: 100, promo_balance: 100, purchased_balance: 0, earned_balance: 0, updated_at: '2026-11-20' }],
    ['u_creator', { user_id: 'u_creator', balance: 1500, promo_balance: 0, purchased_balance: 0, earned_balance: 1500, updated_at: '2026-11-20' }],
    ['u_admin', { user_id: 'u_admin', balance: 100, promo_balance: 100, purchased_balance: 0, earned_balance: 0, updated_at: '2026-11-20' }]
  ]);
  const orders: Array<Record<string, unknown>> = [];
  const payouts: Array<Record<string, unknown>> = [];
  const ledger: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM users WHERE id = ?')) {
      const u = users.get(String(args[0]));
      return { results: u ? [u] : [] };
    }
    if (q.startsWith('SELECT * FROM wallets WHERE user_id = ?')) {
      const w = wallets.get(String(args[0]));
      return { results: w ? [w] : [] };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance + ?')) {
      const uid = String(args[5]);
      const prev = wallets.get(uid);
      if (prev) {
        prev.balance += Number(args[0]);
        prev.promo_balance += Number(args[1]);
        prev.purchased_balance += Number(args[2]);
        prev.earned_balance += Number(args[3]);
        prev.updated_at = String(args[4]);
      }
      return { results: [], changes: prev ? 1 : 0 };
    }
    if (q.startsWith('UPDATE wallets SET balance = balance - ?')) {
      if (q.includes('earned_balance >= ?')) {
        const uid = String(args[3]);
        const prev = wallets.get(uid);
        if (!prev || prev.balance < Number(args[4]) || prev.earned_balance < Number(args[5])) {
          return { results: [], changes: 0 };
        }
        prev.balance -= Number(args[0]);
        prev.earned_balance -= Number(args[1]);
        prev.updated_at = String(args[2]);
        return { results: [], changes: 1 };
      }
      const uid = String(args[5]);
      const prev = wallets.get(uid);
      if (!prev || prev.balance < Number(args[6])) return { results: [], changes: 0 };
      prev.balance -= Number(args[0]);
      prev.earned_balance = Math.max(0, prev.earned_balance - Number(args[3]));
      prev.updated_at = String(args[4]);
      return { results: [], changes: 1 };
    }
    if (q.startsWith('UPDATE wallets SET balance = ?, earned_balance = ?')) {
      const uid = String(args[3]);
      const prev = wallets.get(uid);
      if (prev) {
        prev.balance = Number(args[0]);
        prev.earned_balance = Number(args[1]);
        prev.updated_at = String(args[2]);
      }
      return { results: [], changes: 1 };
    }
    if (q.startsWith('INSERT INTO coin_ledger')) {
      ledger.push({ id: args[0], user_id: args[1], delta: args[2], balance_after: args[3], reason: args[4], ref_id: args[5], created_at: args[6] });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('INSERT INTO coin_topup_orders')) {
      orders.push({
        id: args[0], user_id: args[1], pack_id: args[2], coins_amount: args[3],
        amount_usd_cents: args[4], amount_thb_satang: args[5], currency: args[6],
        provider: args[7], provider_ref: args[8], status: 'pending', created_at: args[9], paid_at: null
      });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('SELECT * FROM coin_topup_orders WHERE id = ?')) {
      const o = orders.find((x) => x.id === args[0]);
      return { results: o ? [o] : [] };
    }
    if (q.startsWith('SELECT * FROM coin_topup_orders WHERE provider = ? AND provider_ref = ?')) {
      const o = orders.find((x) => x.provider === args[0] && x.provider_ref === args[1]);
      return { results: o ? [o] : [] };
    }
    if (q.startsWith('SELECT * FROM coin_topup_orders WHERE user_id = ?')) {
      return { results: orders.filter((x) => x.user_id === args[0]).slice().reverse() };
    }
    if (q.startsWith("UPDATE coin_topup_orders SET status = 'paid'")) {
      const o = orders.find((x) => x.id === args[1] && x.status === 'pending');
      if (!o) return { results: [], changes: 0 };
      o.status = 'paid';
      o.paid_at = args[0];
      return { results: [], changes: 1 };
    }
    if (q.startsWith('INSERT INTO creator_payout_requests')) {
      payouts.push({
        id: args[0], creator_id: args[1], coins_requested: args[2], payout_usd_cents: args[3],
        payout_thb_satang: args[4], fx_rate_satang_per_usd: args[5],
        destination_method: args[6], destination_masked: args[7], status: 'pending',
        reviewed_by: null, review_note: null, created_at: args[8], reviewed_at: null
      });
      return { results: [], changes: 1 };
    }
    if (q.startsWith('SELECT * FROM creator_payout_requests WHERE creator_id = ?')) {
      return { results: payouts.filter((p) => p.creator_id === args[0]).slice().reverse() };
    }
    if (q.startsWith('SELECT * FROM creator_payout_requests WHERE status = ?')) {
      return { results: payouts.filter((p) => p.status === args[0]) };
    }
    if (q.startsWith('SELECT * FROM creator_payout_requests WHERE id = ?')) {
      const p = payouts.find((x) => x.id === args[0]);
      return { results: p ? [p] : [] };
    }
    if (q.startsWith('SELECT * FROM creator_payout_requests ORDER BY')) {
      return { results: payouts.slice().reverse() };
    }
    if (q.startsWith('UPDATE creator_payout_requests SET status = ?')) {
      const p = payouts.find((x) => x.id === args[4]);
      if (p) {
        p.status = args[0];
        p.reviewed_by = args[1];
        p.review_note = args[2];
        p.reviewed_at = args[3];
      }
      return { results: [], changes: p ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO admin_audit_logs')) {
      auditLogs.push({ id: args[0], admin_id: args[1], action: args[3], target_id: args[5] });
      return { results: [], changes: 1 };
    }
    return { results: [], changes: 0 };
  };

  return {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) { bound = args; return stmt; },
        async first<T>() { return (exec(sql, bound).results[0] as T) ?? null; },
        async all<T>() { return { results: exec(sql, bound).results as T[], success: true, meta: { duration: 0 } }; },
        async run() {
          const r = exec(sql, bound);
          return { success: true, meta: { duration: 0, changes: r.changes ?? 0 } };
        }
      };
      return stmt as unknown as D1PreparedStatement;
    }
  } as unknown as D1Database;
}

async function signHmac(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function makeEnv(overrides?: Partial<MochiEnv>): MochiEnv {
  return {
    DB: createM34MockDb(),
    ASSETS: {} as R2Bucket,
    GAME_ROOM: {} as DurableObjectNamespace,
    ENVIRONMENT: 'production',
    JWT_SECRET: 'm34-jwt-secret-key-minimum-32-bytes-ok',
    PAYMENT_WEBHOOK_SECRET: 'm34-webhook-secret-promptpay',
    STRIPE_WEBHOOK_SECRET: 'm34-webhook-secret-stripe',
    ...overrides
  };
}

describe('M34 Real-Money Coin Top-Ups & Creator DevEx Payouts', () => {
  it('lists authoritative coin packs, creates orders, verifies signed webhooks idempotently, and blocks production sandbox', async () => {
    const env = makeEnv();
    const buyerToken = await signToken({ id: 'u_buyer', username: 'buyer', email: 'b@mochi.test', role: 'player' }, env.JWT_SECRET!);

    const packsRes = await app.request('https://api.test/api/v1/payments/packs', {}, env);
    expect(packsRes.status).toBe(200);
    const packsBody = (await packsRes.json()) as { packs: Array<{ id: string }>; providers: { stripe: boolean; sandbox: boolean } };
    expect(packsBody.packs.length).toBeGreaterThanOrEqual(4);
    expect(packsBody.providers.stripe).toBe(true);
    expect(packsBody.providers.sandbox).toBe(false);

    // Production blocks unverified sandbox checkout
    const sbBlock = await app.request('https://api.test/api/v1/payments/checkout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ packId: 'pack_1000', provider: 'sandbox' })
    }, env);
    expect(sbBlock.status).toBe(403);

    // Create real Stripe order
    const orderRes = await app.request('https://api.test/api/v1/payments/checkout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${buyerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ packId: 'pack_1000', provider: 'stripe', currency: 'USD' })
    }, env);
    expect(orderRes.status).toBe(201);
    const { order } = (await orderRes.json()) as { order: { id: string; coinsAmount: number; providerRef: string } };
    expect(order.coinsAmount).toBe(1050); // 1000 + 50 bonus

    // Invalid webhook signature is rejected
    const payload = JSON.stringify({ orderId: order.id, providerRef: order.providerRef });
    const badHook = await app.request('https://api.test/api/v1/payments/webhook/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': 't=1700000000,v1=deadbeef' },
      body: payload
    }, env);
    expect(badHook.status).toBe(401);

    // Valid Stripe-formatted signature credits wallet once even when replayed
    const ts = '1700000000';
    const v1 = await signHmac(env.STRIPE_WEBHOOK_SECRET!, `${ts}.${payload}`);
    const okHook = await app.request('https://api.test/api/v1/payments/webhook/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${ts},v1=${v1}` },
      body: payload
    }, env);
    expect(okHook.status).toBe(200);
    const okData = (await okHook.json()) as { balance: number; alreadyFulfilled: boolean };
    expect(okData.balance).toBe(1150); // 100 initial + 1050 (pack_1000: 1000 + 50 bonus)
    expect(okData.alreadyFulfilled).toBe(false);

    const replayHook = await app.request('https://api.test/api/v1/payments/webhook/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${ts},v1=${v1}` },
      body: payload
    }, env);
    expect(replayHook.status).toBe(200);
    const replayData = (await replayHook.json()) as { balance: number; alreadyFulfilled: boolean };
    expect(replayData.alreadyFulfilled).toBe(true);
    expect(replayData.balance).toBe(1150);

    // Bonus coins must land in non-cashable promo_balance (cannot mint DevEx earnings)
    const walletRes = await app.request('https://api.test/api/v1/shop/wallet', {
      headers: { Authorization: `Bearer ${buyerToken}` }
    }, env);
    const walletBody = (await walletRes.json()) as { wallet: { balance: number; purchasedBalance: number; promoBalance: number } };
    expect(walletBody.wallet.balance).toBe(1150);
    expect(walletBody.wallet.purchasedBalance).toBe(1000);
    expect(walletBody.wallet.promoBalance).toBe(150); // 100 starter + 50 non-cashable top-up bonus
  });

  it('enforces DevEx payout bounds, masks destinations, and refunds earned balance on admin rejection', async () => {
    const env = { ...makeEnv(), ENVIRONMENT: 'staging', DEVEX_KYC_REQUIRED: 'false' };
    const creatorToken = await signToken({ id: 'u_creator', username: 'maker', email: 'm@mochi.test', role: 'creator' }, env.JWT_SECRET!);
    const adminToken = await signToken({ id: 'u_admin', username: 'mod', email: 'a@mochi.test', role: 'admin' }, env.JWT_SECRET!);

    const belowMin = await app.request('https://api.test/api/v1/payments/payouts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ coinsRequested: 500, method: 'promptpay', destination: '0812345678' })
    }, env);
    expect(belowMin.status).toBe(400);

    const reqRes = await app.request('https://api.test/api/v1/payments/payouts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${creatorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ coinsRequested: 1000, method: 'promptpay', destination: '0812345678' })
    }, env);
    expect(reqRes.status).toBe(201);
    const created = (await reqRes.json()) as { payout: { id: string; destinationMasked: string; payoutUsdCents: number }; earnedBalance: number };
    expect(created.payout.destinationMasked).toBe('******5678');
    expect(created.payout.payoutUsdCents).toBe(450); // 1000 MC * $0.0045 (Roblox: $0.0035)
    expect(created.earnedBalance).toBe(500);

    const listAdmin = await app.request('https://api.test/api/v1/admin/payouts?status=pending', {
      headers: { Authorization: `Bearer ${adminToken}` }
    }, env);
    expect(listAdmin.status).toBe(200);

    const rejectRes = await app.request(`https://api.test/api/v1/admin/payouts/${created.payout.id}/review`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reject', note: 'Verify ID first' })
    }, env);
    expect(rejectRes.status).toBe(200);

    const walletAfter = await app.request('https://api.test/api/v1/shop/wallet', {
      headers: { Authorization: `Bearer ${creatorToken}` }
    }, env);
    const wBody = (await walletAfter.json()) as { wallet: { balance: number; earnedBalance: number } };
    expect(wBody.wallet.balance).toBe(1500);
    expect(wBody.wallet.earnedBalance).toBe(1500);
  });
});
