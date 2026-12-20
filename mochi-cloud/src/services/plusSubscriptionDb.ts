// Mochi Plus subscription persistence: webhook-driven subscription state and
// the idempotent monthly 450 MC stipend credited into purchased_balance.

import { creditCoins } from './walletDb';
import { fulfillTopupOrder, type TopupOrderRecord } from './paymentDb';
import { setPlusStatus, getPlusStatus, type PlusMembershipRecord } from './socialContentDb';
import type { PaymentCurrency, PaymentProvider } from './paymentProviders';

export const MOCHI_PLUS_MONTHLY_COINS = 450;
export const MOCHI_PLUS_PRICE_THB_SATANG = 14900;
export const MOCHI_PLUS_PRICE_USD_CENTS = 499;

export type PlusSubStatus = 'active' | 'past_due' | 'cancelled';

export interface PlusSubscriptionRecord {
  id: string;
  userId: string;
  provider: PaymentProvider;
  providerSubId: string;
  status: PlusSubStatus;
  monthlyCoinsGrant: number;
  currentPeriodEnd: string;
  createdAt: string;
  updatedAt: string;
}

interface PlusSubRow {
  id: string;
  user_id: string;
  provider: PaymentProvider;
  provider_sub_id: string;
  status: PlusSubStatus;
  monthly_coins_grant: number;
  current_period_end: string;
  created_at: string;
  updated_at: string;
}

function mapSub(row: PlusSubRow): PlusSubscriptionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerSubId: row.provider_sub_id,
    status: row.status,
    monthlyCoinsGrant: Number(row.monthly_coins_grant),
    currentPeriodEnd: row.current_period_end,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function syncPlusSubscription(
  db: D1Database,
  input: {
    userId: string;
    provider: PaymentProvider;
    providerSubId: string;
    status: PlusSubStatus;
    currentPeriodEnd: string;
    grantMonthlyCoins?: boolean;
  }
): Promise<PlusSubscriptionRecord> {
  const now = new Date().toISOString();
  const existing = await db
    .prepare('SELECT * FROM mochi_plus_subscriptions WHERE provider = ? AND provider_sub_id = ? LIMIT 1')
    .bind(input.provider, input.providerSubId)
    .first<PlusSubRow>();

  let record: PlusSubscriptionRecord;
  if (existing) {
    await db
      .prepare(
        `UPDATE mochi_plus_subscriptions
            SET status = ?, current_period_end = ?, updated_at = ?
          WHERE provider = ? AND provider_sub_id = ?`
      )
      .bind(input.status, input.currentPeriodEnd, now, input.provider, input.providerSubId)
      .run();
    record = { ...mapSub(existing), status: input.status, currentPeriodEnd: input.currentPeriodEnd, updatedAt: now };
  } else {
    const id = `plus_${crypto.randomUUID().slice(0, 16)}`;
    await db
      .prepare(
        `INSERT INTO mochi_plus_subscriptions
           (id, user_id, provider, provider_sub_id, status, monthly_coins_grant, current_period_end, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        input.userId,
        input.provider,
        input.providerSubId,
        input.status,
        MOCHI_PLUS_MONTHLY_COINS,
        input.currentPeriodEnd,
        now,
        now
      )
      .run();
    record = {
      id,
      userId: input.userId,
      provider: input.provider,
      providerSubId: input.providerSubId,
      status: input.status,
      monthlyCoinsGrant: MOCHI_PLUS_MONTHLY_COINS,
      currentPeriodEnd: input.currentPeriodEnd,
      createdAt: now,
      updatedAt: now
    };
  }

  if (input.status === 'active' && input.grantMonthlyCoins !== false) {
    await creditCoins(db, input.userId, MOCHI_PLUS_MONTHLY_COINS, 'Mochi Plus monthly stipend', record.id, {
      bucket: 'purchased',
      entryType: 'plus_stipend',
      idempotencyKey: `plus:${input.provider}:${input.providerSubId}:${input.currentPeriodEnd}`
    });
  }

  await setPlusStatus(db, input.userId, input.status === 'active').catch(() => undefined);
  return record;
}

export async function createPlusCheckoutOrder(
  db: D1Database,
  userId: string,
  input: { provider: PaymentProvider; currency?: PaymentCurrency }
): Promise<TopupOrderRecord> {
  const currency: PaymentCurrency = input.currency === 'USD' ? 'USD' : 'THB';
  const id = `ord_${crypto.randomUUID().slice(0, 14)}`;
  const providerRef = `plus_${input.provider}_${crypto.randomUUID().slice(0, 14)}`;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO coin_topup_orders (id, user_id, pack_id, coins_amount, amount_usd_cents, amount_thb_satang, currency, provider, provider_ref, status, created_at, paid_at)
       VALUES (?, ?, 'mochi_plus_monthly', ?, ?, ?, ?, ?, ?, 'pending', ?, NULL)`
    )
    .bind(
      id,
      userId,
      MOCHI_PLUS_MONTHLY_COINS,
      MOCHI_PLUS_PRICE_USD_CENTS,
      MOCHI_PLUS_PRICE_THB_SATANG,
      currency,
      input.provider,
      providerRef,
      now
    )
    .run();
  return {
    id,
    userId,
    packId: 'mochi_plus_monthly',
    coinsAmount: MOCHI_PLUS_MONTHLY_COINS,
    amountUsdCents: MOCHI_PLUS_PRICE_USD_CENTS,
    amountThbSatang: MOCHI_PLUS_PRICE_THB_SATANG,
    currency,
    provider: input.provider,
    providerRef,
    status: 'pending',
    createdAt: now,
    paidAt: null
  };
}

export async function activatePlusFromOrder(
  db: D1Database,
  orderId: string,
  userId: string,
  opts: { requireSandbox?: boolean } = {}
): Promise<{ order: TopupOrderRecord; membership: PlusMembershipRecord; balance: number; alreadyActive: boolean } | null> {
  const row = await db
    .prepare('SELECT * FROM coin_topup_orders WHERE id = ? LIMIT 1')
    .bind(orderId)
    .first<{ id: string; user_id: string; provider: PaymentProvider; pack_id: string; status: string }>();
  if (!row || row.user_id !== userId) return null;
  if (opts.requireSandbox && row.provider !== 'sandbox') {
    throw new Error('Only sandbox subscription orders can be activated without a webhook');
  }
  const fulfilled = await fulfillTopupOrder(db, { orderId });
  if (!fulfilled) return null;
  const membership = await setPlusStatus(db, userId, true);
  return {
    order: fulfilled.order,
    membership,
    balance: fulfilled.balance,
    alreadyActive: fulfilled.alreadyFulfilled
  };
}

export async function getPlusMembership(db: D1Database, userId: string): Promise<PlusMembershipRecord> {
  return getPlusStatus(db, userId);
}
