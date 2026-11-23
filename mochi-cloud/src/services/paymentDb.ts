// D1 persistence for M34 Real-Money Coin Top-Up Orders & Creator DevEx Payout Requests.

import {
  CREATOR_USD_CENTS_PER_COIN,
  findCoinPack,
  maskPayoutDestination,
  MIN_PAYOUT_COINS,
  type PaymentCurrency,
  type PaymentProvider
} from './paymentProviders';
import { creditCoins, debitEarnedCoins } from './walletDb';

export type TopupStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type PayoutMethod = 'promptpay' | 'bank' | 'paypal';
export type PayoutStatus = 'pending' | 'approved' | 'rejected' | 'paid';
export type PayoutReviewAction = 'approve' | 'reject' | 'mark_paid';

export interface TopupOrderRecord {
  id: string;
  userId: string;
  packId: string;
  coinsAmount: number;
  amountUsdCents: number;
  amountThbSatang: number;
  currency: PaymentCurrency;
  provider: PaymentProvider;
  providerRef: string;
  status: TopupStatus;
  createdAt: string;
  paidAt: string | null;
}

export interface PayoutRequestRecord {
  id: string;
  creatorId: string;
  coinsRequested: number;
  payoutUsdCents: number;
  destinationMethod: PayoutMethod;
  destinationMasked: string;
  status: PayoutStatus;
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

interface TopupOrderRow {
  id: string;
  user_id: string;
  pack_id: string;
  coins_amount: number;
  amount_usd_cents: number;
  amount_thb_satang: number;
  currency: PaymentCurrency;
  provider: PaymentProvider;
  provider_ref: string;
  status: TopupStatus;
  created_at: string;
  paid_at: string | null;
}

interface PayoutRow {
  id: string;
  creator_id: string;
  coins_requested: number;
  payout_usd_cents: number;
  destination_method: PayoutMethod;
  destination_masked: string;
  status: PayoutStatus;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

function mapOrder(r: TopupOrderRow): TopupOrderRecord {
  return {
    id: r.id, userId: r.user_id, packId: r.pack_id,
    coinsAmount: Number(r.coins_amount), amountUsdCents: Number(r.amount_usd_cents),
    amountThbSatang: Number(r.amount_thb_satang), currency: r.currency,
    provider: r.provider, providerRef: r.provider_ref, status: r.status,
    createdAt: r.created_at, paidAt: r.paid_at
  };
}

function mapPayout(r: PayoutRow): PayoutRequestRecord {
  return {
    id: r.id, creatorId: r.creator_id, coinsRequested: Number(r.coins_requested),
    payoutUsdCents: Number(r.payout_usd_cents), destinationMethod: r.destination_method,
    destinationMasked: r.destination_masked, status: r.status,
    reviewedBy: r.reviewed_by, reviewNote: r.review_note,
    createdAt: r.created_at, reviewedAt: r.reviewed_at
  };
}

export async function createTopupCheckout(
  db: D1Database,
  userId: string,
  input: { packId: string; provider: PaymentProvider; currency?: PaymentCurrency }
): Promise<TopupOrderRecord> {
  const pack = findCoinPack(input.packId);
  if (!pack) throw new Error('Invalid coin pack');
  const currency: PaymentCurrency = input.currency === 'USD' ? 'USD' : 'THB';
  const totalCoins = pack.coins + pack.bonusCoins;
  const orderId = `ord_${crypto.randomUUID().slice(0, 14)}`;
  const providerRef = `${input.provider}_${crypto.randomUUID().slice(0, 16)}`;
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO coin_topup_orders (id, user_id, pack_id, coins_amount, amount_usd_cents, amount_thb_satang, currency, provider, provider_ref, status, created_at, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL)`
    )
    .bind(orderId, userId, pack.id, totalCoins, pack.usdCents, pack.thbSatang, currency, input.provider, providerRef, now)
    .run();

  return {
    id: orderId, userId, packId: pack.id, coinsAmount: totalCoins,
    amountUsdCents: pack.usdCents, amountThbSatang: pack.thbSatang,
    currency, provider: input.provider, providerRef, status: 'pending',
    createdAt: now, paidAt: null
  };
}

export async function fulfillTopupOrder(
  db: D1Database,
  lookup: { orderId?: string; provider?: PaymentProvider; providerRef?: string }
): Promise<{ order: TopupOrderRecord; balance: number; alreadyFulfilled: boolean } | null> {
  let row: TopupOrderRow | null = null;
  if (lookup.orderId) {
    row = await db.prepare('SELECT * FROM coin_topup_orders WHERE id = ? LIMIT 1').bind(lookup.orderId).first<TopupOrderRow>();
  } else if (lookup.provider && lookup.providerRef) {
    row = await db
      .prepare('SELECT * FROM coin_topup_orders WHERE provider = ? AND provider_ref = ? LIMIT 1')
      .bind(lookup.provider, lookup.providerRef)
      .first<TopupOrderRow>();
  }
  if (!row) return null;

  if (row.status === 'paid') {
    const { getOrCreateWallet } = await import('./walletDb');
    const wallet = await getOrCreateWallet(db, row.user_id);
    return { order: mapOrder(row), balance: wallet.balance, alreadyFulfilled: true };
  }

  const now = new Date().toISOString();
  const updateRes = await db
    .prepare(`UPDATE coin_topup_orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'`)
    .bind(now, row.id)
    .run();

  const changes = (updateRes.meta as { changes?: number } | undefined)?.changes;
  if (typeof changes === 'number' && changes === 0) {
    const { getOrCreateWallet } = await import('./walletDb');
    const wallet = await getOrCreateWallet(db, row.user_id);
    return { order: { ...mapOrder(row), status: 'paid', paidAt: row.paid_at ?? now }, balance: wallet.balance, alreadyFulfilled: true };
  }

  const credited = await creditCoins(db, row.user_id, Number(row.coins_amount), `Coin top-up (${row.pack_id})`, row.id, false);
  return {
    order: { ...mapOrder(row), status: 'paid', paidAt: now },
    balance: credited.wallet.balance,
    alreadyFulfilled: false
  };
}

export async function listMyTopupOrders(db: D1Database, userId: string, limit = 25): Promise<TopupOrderRecord[]> {
  const res = await db
    .prepare('SELECT * FROM coin_topup_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .bind(userId, Math.max(1, Math.min(50, limit)))
    .all<TopupOrderRow>();
  return (res.results ?? []).map(mapOrder);
}

export async function createPayoutRequest(
  db: D1Database,
  creatorId: string,
  input: { coinsRequested: number; method: PayoutMethod; destination: string }
): Promise<{ payout: PayoutRequestRecord; balance: number; earnedBalance: number }> {
  const coins = Math.floor(Number(input.coinsRequested));
  if (!Number.isFinite(coins) || coins < MIN_PAYOUT_COINS) {
    throw new Error(`Minimum creator payout is ${MIN_PAYOUT_COINS} earned MC`);
  }
  const dest = (input.destination || '').trim();
  if (dest.length < 4) {
    throw new Error('Payout destination identifier is required');
  }

  const id = `pay_${crypto.randomUUID().slice(0, 14)}`;
  const { wallet } = await debitEarnedCoins(db, creatorId, coins, 'Creator DevEx payout request', id);
  const usdCents = Math.max(1, Math.round(coins * CREATOR_USD_CENTS_PER_COIN));
  const masked = maskPayoutDestination(dest);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO creator_payout_requests (id, creator_id, coins_requested, payout_usd_cents, destination_method, destination_masked, status, reviewed_by, review_note, created_at, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, NULL)`
    )
    .bind(id, creatorId, coins, usdCents, input.method, masked, now)
    .run();

  return {
    payout: {
      id, creatorId, coinsRequested: coins, payoutUsdCents: usdCents,
      destinationMethod: input.method, destinationMasked: masked, status: 'pending',
      reviewedBy: null, reviewNote: null, createdAt: now, reviewedAt: null
    },
    balance: wallet.balance,
    earnedBalance: wallet.earnedBalance
  };
}

export async function listMyPayoutRequests(db: D1Database, creatorId: string): Promise<PayoutRequestRecord[]> {
  const res = await db
    .prepare('SELECT * FROM creator_payout_requests WHERE creator_id = ? ORDER BY created_at DESC LIMIT 30')
    .bind(creatorId)
    .all<PayoutRow>();
  return (res.results ?? []).map(mapPayout);
}

export async function listAdminPayoutRequests(db: D1Database, status = 'pending'): Promise<PayoutRequestRecord[]> {
  const res = status === 'all'
    ? await db.prepare('SELECT * FROM creator_payout_requests ORDER BY created_at DESC LIMIT 50').all<PayoutRow>()
    : await db.prepare('SELECT * FROM creator_payout_requests WHERE status = ? ORDER BY created_at ASC LIMIT 50').bind(status).all<PayoutRow>();
  return (res.results ?? []).map(mapPayout);
}

export async function reviewPayoutRequest(
  db: D1Database,
  requestId: string,
  action: PayoutReviewAction,
  admin: { id: string; username: string },
  note?: string
): Promise<PayoutRequestRecord | null> {
  const row = await db.prepare('SELECT * FROM creator_payout_requests WHERE id = ? LIMIT 1').bind(requestId).first<PayoutRow>();
  if (!row) return null;

  const nextStatus: PayoutStatus = action === 'approve' ? 'approved' : action === 'mark_paid' ? 'paid' : 'rejected';
  const now = new Date().toISOString();
  const cleanNote = (note || '').trim().slice(0, 200) || null;

  if (row.status === 'rejected' || row.status === 'paid') {
    throw new Error(`Payout request already finalized (${row.status})`);
  }

  await db
    .prepare('UPDATE creator_payout_requests SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?')
    .bind(nextStatus, admin.username, cleanNote, now, requestId)
    .run();

  if (action === 'reject') {
    await creditCoins(db, row.creator_id, Number(row.coins_requested), 'DevEx payout rejected refund', requestId, true);
  }

  const logId = `aud_${crypto.randomUUID().slice(0, 12)}`;
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, 'payout', ?, ?, ?)`
    )
    .bind(logId, admin.id, admin.username, `payout_${action}`, requestId, `status=${nextStatus},coins=${row.coins_requested}`, now)
    .run();

  return { ...mapPayout(row), status: nextStatus, reviewedBy: admin.username, reviewNote: cleanNote, reviewedAt: now };
}
