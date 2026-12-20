// Payment webhook replay protection and top-up refund / dispute clawback.
// A refund takes back bonus promo coins first, then purchased coins; any part
// of the purchased coins already spent becomes frozen_balance debt.

import { findCoinPack, type PaymentProvider } from './paymentProviders';
import { getOrCreateWallet } from './walletDb';
import { reverseEscrowByBuyer } from './economyEscrow';
import { sha256Hex } from './sha256';

export interface WebhookEventInput {
  provider: PaymentProvider;
  eventId: string;
  eventType: string;
  rawBody: string;
}

export async function recordWebhookEvent(
  db: D1Database,
  input: WebhookEventInput
): Promise<{ duplicate: boolean }> {
  const payloadHash = sha256Hex(new TextEncoder().encode(input.rawBody || ''));
  const now = new Date().toISOString();
  const id = `whe_${crypto.randomUUID().slice(0, 16)}`;
  try {
    await db
      .prepare(
        `INSERT INTO payment_webhook_events (id, provider, event_id, event_type, payload_hash, status, processed_at)
         VALUES (?, ?, ?, ?, ?, 'processed', ?)`
      )
      .bind(id, input.provider, input.eventId, input.eventType, payloadHash, now)
      .run();
    return { duplicate: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/UNIQUE|constraint/i.test(message)) return { duplicate: true };
    throw err;
  }
}

export interface RefundOptions {
  mode: 'refund' | 'dispute';
  reason?: string;
  actor?: { id: string; username: string };
}

export interface RefundResult {
  orderId: string;
  userId: string;
  status: 'refunded';
  mode: 'refund' | 'dispute';
  clawedBack: number;
  promoReclaimed: number;
  frozenShortfall: number;
  reversedEscrow: number;
}

interface TopupOrderRow {
  id: string;
  user_id: string;
  pack_id: string;
  coins_amount: number;
  provider: PaymentProvider;
  provider_ref: string;
  status: string;
}

export async function processTopupRefund(
  db: D1Database,
  lookup: { orderId?: string; provider?: PaymentProvider; providerRef?: string },
  opts: RefundOptions
): Promise<RefundResult | null> {
  let order: TopupOrderRow | null = null;
  if (lookup.orderId) {
    order = await db.prepare('SELECT * FROM coin_topup_orders WHERE id = ? LIMIT 1').bind(lookup.orderId).first<TopupOrderRow>();
  } else if (lookup.provider && lookup.providerRef) {
    order = await db
      .prepare('SELECT * FROM coin_topup_orders WHERE provider = ? AND provider_ref = ? LIMIT 1')
      .bind(lookup.provider, lookup.providerRef)
      .first<TopupOrderRow>();
  }
  if (!order) return null;
  if (order.status === 'refunded') {
    throw new Error('Order has already been refunded');
  }

  const now = new Date().toISOString();
  await db
    .prepare(`UPDATE coin_topup_orders SET status = 'refunded' WHERE id = ?`)
    .bind(order.id)
    .run();

  const totalCoins = Number(order.coins_amount);
  const pack = findCoinPack(order.pack_id);
  const purchasedPortion = pack ? Math.min(totalCoins, pack.coins) : totalCoins;
  const bonusPortion = Math.max(0, totalCoins - purchasedPortion);
  const wasPaid = order.status === 'paid';

  const wallet = await getOrCreateWallet(db, order.user_id);
  let promoReclaimed = 0;
  let clawedBack = 0;
  let frozenShortfall = 0;

  if (wasPaid) {
    promoReclaimed = Math.min(bonusPortion, wallet.promoBalance);
    const purchasedTaken = Math.min(purchasedPortion, wallet.purchasedBalance);
    clawedBack = purchasedTaken;
    frozenShortfall = Math.max(0, purchasedPortion - purchasedTaken);
    const balanceDelta = promoReclaimed + purchasedTaken;
    if (balanceDelta > 0 || frozenShortfall > 0) {
      await db
        .prepare(
          `UPDATE wallets
              SET balance = MAX(0, balance - ?),
                  promo_balance = MAX(0, promo_balance - ?),
                  purchased_balance = MAX(0, purchased_balance - ?),
                  frozen_balance = frozen_balance + ?,
                  updated_at = ?
            WHERE user_id = ?`
        )
        .bind(balanceDelta, promoReclaimed, purchasedTaken, frozenShortfall, now, order.user_id)
        .run();
      await db
        .prepare('UPDATE users SET coins = ?, updated_at = ? WHERE id = ?')
        .bind(Math.max(0, wallet.balance - balanceDelta), now, order.user_id)
        .run();
    }
  }

  const reversedEscrow = await reverseEscrowByBuyer(db, order.user_id);

  if (opts.actor) {
    await db
      .prepare(
        `INSERT INTO admin_audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
         VALUES (?, ?, ?, ?, 'order', ?, ?, ?)`
      )
      .bind(
        `aud_${crypto.randomUUID().slice(0, 12)}`,
        opts.actor.id,
        opts.actor.username,
        `order_${opts.mode}`,
        order.id,
        JSON.stringify({
          coins: totalCoins,
          clawedBack,
          promoReclaimed,
          frozenShortfall,
          reversedEscrow,
          reason: opts.reason ?? ''
        }),
        now
      )
      .run();
  }

  return {
    orderId: order.id,
    userId: order.user_id,
    status: 'refunded',
    mode: opts.mode,
    clawedBack,
    promoReclaimed,
    frozenShortfall,
    reversedEscrow
  };
}
