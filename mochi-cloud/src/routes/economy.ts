// User- and creator-facing Phase 2 & 3 economy routes:
// public fee policy, escrow history, KYC submission, group revenue splits, and ProcessReceipt delivery.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { CREATOR_SHARE_BPS, MIN_PLATFORM_CUT_BPS } from '../services/economyPolicy';
import { listCreatorEscrow, resolveEscrowDays } from '../services/economyEscrow';
import { getKycProfile, submitKycProfile } from '../services/kycDb';
import {
  COIN_PACKS,
  CREATOR_THB_SATANG_PER_COIN,
  CREATOR_USD_CENTS_PER_COIN,
  MIN_PAYOUT_BY_METHOD,
  resolveFxSatangPerUsd
} from '../services/paymentProviders';
import {
  MOCHI_PLUS_MONTHLY_COINS,
  MOCHI_PLUS_PRICE_THB_SATANG,
  MOCHI_PLUS_PRICE_USD_CENTS
} from '../services/plusSubscriptionDb';
import {
  acknowledgeDevProductReceipt,
  listPendingDevProductReceipts
} from '../services/productReceipts';
import {
  getGameRevenueSplits,
  setGameRevenueSplits,
  type RevenueSplitEntry
} from '../services/revenueSplitsDb';
import { findGameByIdOrSlug } from '../services/gameDb';
import type { AppVariables, MochiEnv } from '../types/env';

export const economyRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// GET /api/v1/economy/policy - Public pricing, creator revenue share cuts, FX rate, and thresholds
economyRouter.get('/policy', (c) => {
  return c.json({
    success: true,
    creatorShareBps: CREATOR_SHARE_BPS,
    minPlatformCutBps: MIN_PLATFORM_CUT_BPS,
    devExRates: {
      usdCentsPerCoin: CREATOR_USD_CENTS_PER_COIN,
      thbSatangPerCoin: CREATOR_THB_SATANG_PER_COIN
    },
    escrowHoldDays: resolveEscrowDays(c.env),
    fxSatangPerUsd: resolveFxSatangPerUsd(c.env.USD_TO_THB_RATE),
    minPayoutByMethod: MIN_PAYOUT_BY_METHOD,
    packs: COIN_PACKS,
    mochiPlus: {
      monthlyCoinsGrant: MOCHI_PLUS_MONTHLY_COINS,
      priceThbSatang: MOCHI_PLUS_PRICE_THB_SATANG,
      priceUsdCents: MOCHI_PLUS_PRICE_USD_CENTS
    }
  }, 200);
});

// GET /api/v1/economy/escrow - Creator's pending/released escrow entries
economyRouter.get('/escrow', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const entries = await listCreatorEscrow(c.env.DB, user.id);
  return c.json({ success: true, entries, escrowHoldDays: resolveEscrowDays(c.env) }, 200);
});

// GET /api/v1/economy/kyc - Current user's masked KYC status
economyRouter.get('/kyc', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const profile = await getKycProfile(c.env.DB, user.id);
  return c.json({ success: true, kyc: profile }, 200);
});

// POST /api/v1/economy/kyc - Submit masked KYC/tax profile for DevEx eligibility
economyRouter.post('/kyc', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    fullName?: string;
    taxCountry?: string;
    idNumber?: string;
  };
  try {
    const profile = await submitKycProfile(c.env.DB, user.id, {
      fullName: String(body.fullName || ''),
      taxCountry: body.taxCountry,
      idNumber: String(body.idNumber || '')
    });
    return c.json({ success: true, kyc: profile }, 201);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Invalid KYC input' }, 400);
  }
});

// GET /api/v1/economy/games/:id/splits - Inspect configured group/team splits
economyRouter.get('/games/:id/splits', authMiddleware, async (c) => {
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('id') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const splits = await getGameRevenueSplits(c.env.DB, game.id);
  return c.json({ success: true, gameId: game.id, splits }, 200);
});

// PUT /api/v1/economy/games/:id/splits - Replace group/team revenue splits (must sum to 10,000 bps)
economyRouter.put('/games/:id/splits', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { splits?: RevenueSplitEntry[] };
  const result = await setGameRevenueSplits(c.env.DB, c.req.param('id') || '', user.id, user.role, body.splits ?? []);
  if (!result.splits) return c.json({ error: result.error || 'Invalid splits' }, result.status ?? 400);
  return c.json({ success: true, splits: result.splits }, 200);
});

// GET /api/v1/economy/games/:id/receipts/pending - Unacknowledged DevProduct purchases for buyer
economyRouter.get('/games/:id/receipts/pending', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('id') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const receipts = await listPendingDevProductReceipts(c.env.DB, game.id, user.id);
  return c.json({ success: true, receipts }, 200);
});

// POST /api/v1/economy/receipts/:receiptId/ack - Mark DevProduct delivered (idempotent ProcessReceipt)
economyRouter.post('/receipts/:receiptId/ack', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const result = await acknowledgeDevProductReceipt(c.env.DB, c.req.param('receiptId') || '', user.id);
  if (!result) return c.json({ error: 'Receipt not found' }, 404);
  return c.json({ success: true, ...result }, 200);
});
