// Admin backoffice economy endpoints: platform revenue summary, escrow release,
// KYC verification queue, and order refund / chargeback clawbacks.

import { Hono } from 'hono';
import { adminMiddleware } from '../middleware/admin';
import { releaseMatureEscrow } from '../services/economyEscrow';
import { listKycQueue, reviewKycProfile } from '../services/kycDb';
import { processTopupRefund } from '../services/paymentRefunds';
import type { AppVariables, MochiEnv } from '../types/env';

export const adminEconomyRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

adminEconomyRouter.use('*', adminMiddleware);

// GET /api/v1/admin/economy/summary - Platform revenue ledger & liabilities overview
adminEconomyRouter.get('/summary', async (c) => {
  const totals = await c.env.DB
    .prepare(
      `SELECT COUNT(*) AS tx_count,
              COALESCE(SUM(gross_coins), 0) AS gross_coins,
              COALESCE(SUM(promo_used), 0) AS promo_used,
              COALESCE(SUM(cash_used), 0) AS cash_used,
              COALESCE(SUM(creator_payout), 0) AS creator_payout,
              COALESCE(SUM(platform_fee), 0) AS platform_fee
         FROM platform_revenue_ledger`
    )
    .first<Record<string, number>>();

  const bySource = await c.env.DB
    .prepare(
      `SELECT source, COUNT(*) AS tx_count,
              COALESCE(SUM(gross_coins), 0) AS gross_coins,
              COALESCE(SUM(creator_payout), 0) AS creator_payout,
              COALESCE(SUM(platform_fee), 0) AS platform_fee
         FROM platform_revenue_ledger
        GROUP BY source`
    )
    .all<Record<string, unknown>>();

  const escrow = await c.env.DB
    .prepare(`SELECT COALESCE(SUM(amount_coins), 0) AS pending_coins, COUNT(*) AS pending_count FROM creator_escrow_entries WHERE status = 'pending'`)
    .first<{ pending_coins: number; pending_count: number }>();

  const payouts = await c.env.DB
    .prepare(`SELECT COALESCE(SUM(coins_requested), 0) AS pending_coins, COUNT(*) AS pending_count FROM creator_payout_requests WHERE status IN ('pending', 'approved')`)
    .first<{ pending_coins: number; pending_count: number }>();

  return c.json({
    ok: true,
    totals: totals ?? {},
    bySource: bySource.results ?? [],
    pendingEscrow: escrow ?? { pending_coins: 0, pending_count: 0 },
    pendingPayouts: payouts ?? { pending_coins: 0, pending_count: 0 }
  }, 200);
});

// POST /api/v1/admin/economy/escrow/release - Manually trigger release of mature escrow entries
adminEconomyRouter.post('/escrow/release', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const result = await releaseMatureEscrow(c.env.DB);
  return c.json({ ok: true, ...result }, 200);
});

// GET /api/v1/admin/economy/kyc - Review queue for creator KYC profiles
adminEconomyRouter.get('/kyc', async (c) => {
  const status = c.req.query('status') || 'pending';
  const profiles = await listKycQueue(c.env.DB, status);
  return c.json({ ok: true, profiles }, 200);
});

// POST /api/v1/admin/economy/kyc/:userId/review - Verify or reject creator KYC
adminEconomyRouter.post('/kyc/:userId/review', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { action?: 'verify' | 'reject'; note?: string };
  if (body.action !== 'verify' && body.action !== 'reject') {
    return c.json({ error: 'action must be verify or reject' }, 400);
  }
  const reviewed = await reviewKycProfile(c.env.DB, c.req.param('userId') || '', body.action, { id: admin.id, username: admin.username }, body.note);
  if (!reviewed) return c.json({ error: 'KYC profile not found' }, 404);
  return c.json({ ok: true, kyc: reviewed }, 200);
});

// POST /api/v1/admin/economy/orders/:orderId/refund - Refund a paid order and claw back / freeze shortfall
adminEconomyRouter.post('/orders/:orderId/refund', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { mode?: 'refund' | 'dispute'; reason?: string };
  try {
    const result = await processTopupRefund(
      c.env.DB,
      { orderId: c.req.param('orderId') || '' },
      { mode: body.mode === 'dispute' ? 'dispute' : 'refund', reason: body.reason, actor: { id: admin.id, username: admin.username } }
    );
    if (!result) return c.json({ error: 'Order not found' }, 404);
    return c.json({ ok: true, refund: result }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Refund failed' }, 409);
  }
});
