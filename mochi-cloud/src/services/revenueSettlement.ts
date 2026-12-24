// Central settlement for every coin-denominated purchase surface: debits the
// buyer through the wallet bucket policy, records the platform fee, and routes
// the creator share either to escrow (holdDays > 0) or straight to earnings.

import {
  computeRevenueSplit,
  allocateDebitBuckets,
  type EconomyRevenueSource,
  type RevenueSplit
} from './economyPolicy';
import { creditCoins, debitCoins, getOrCreateWallet } from './walletDb';
import { createEscrowEntries } from './economyEscrow';
import { allocateCreatorPayout, type RevenueSplitEntry } from './revenueSplitsDb';

export interface SettlePurchaseInput {
  source: EconomyRevenueSource;
  buyerId: string;
  /** Null for platform-owned or system items with no external creator. */
  creatorId: string | null;
  priceCoins: number;
  refId: string;
  buyerReason: string;
  creatorReason: string;
  escrowHoldDays?: number;
  /** Admin/system-owned items still record platform revenue but mint no creator earnings. */
  skipCreatorPayout?: boolean;
  revenueSplits?: RevenueSplitEntry[];
  txGroupId?: string;
}

export interface SettlePurchaseResult {
  split: RevenueSplit;
  buyerBalance: number;
  txGroupId: string;
  /** Same as split.creatorPayout; kept for callers that read a flat field. */
  creatorShare?: number;
}

export async function settlePurchase(
  db: D1Database,
  input: SettlePurchaseInput
): Promise<SettlePurchaseResult> {
  const price = Math.max(0, Math.floor(input.priceCoins));
  const txGroupId = input.txGroupId || input.refId || `txg_${crypto.randomUUID().slice(0, 14)}`;
  const now = new Date().toISOString();

  const wallet = await getOrCreateWallet(db, input.buyerId);
  const allocation = allocateDebitBuckets(wallet, price);
  const promoUsed = allocation.promoUsed;
  const cashUsed = allocation.purchasedUsed + allocation.earnedUsed;
  const split = computeRevenueSplit({ priceCoins: price, source: input.source, promoUsed, cashUsed });

  let buyerBalance = wallet.balance;
  if (price > 0) {
    const debited = await debitCoins(db, input.buyerId, price, input.buyerReason, input.refId);
    buyerBalance = debited.wallet.balance;
  }

  await db
    .prepare(
      `INSERT INTO platform_revenue_ledger
         (id, tx_group_id, source, ref_id, buyer_id, creator_id, gross_coins, promo_used, cash_used, creator_payout, platform_fee, creator_share_bps, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      `prl_${crypto.randomUUID().slice(0, 16)}`,
      txGroupId,
      input.source,
      input.refId,
      input.buyerId,
      input.creatorId || 'system',
      split.grossCoins,
      split.promoUsed,
      split.cashUsed,
      split.creatorPayout,
      split.platformFee,
      split.creatorShareBps,
      now
    )
    .run();

  if (split.creatorPayout > 0 && !input.skipCreatorPayout) {
    const beneficiaries = allocateCreatorPayout(split.creatorPayout, input.revenueSplits, input.creatorId || 'system');
    const holdDays = Math.max(0, Math.floor(input.escrowHoldDays ?? 0));
    if (holdDays > 0) {
      await createEscrowEntries(db, {
        txGroupId,
        source: input.source,
        refId: input.refId,
        entries: beneficiaries,
        holdDays
      });
    } else {
      for (const entry of beneficiaries) {
        await getOrCreateWallet(db, entry.creatorId);
        await creditCoins(db, entry.creatorId, entry.amountCoins, input.creatorReason, input.refId, {
          bucket: 'earned',
          entryType: 'sale_earning',
          idempotencyKey: `sale:${input.refId}:${entry.creatorId}`,
          txGroupId,
          counterpartyId: input.buyerId
        });
      }
    }
  }

  return { split, buyerBalance, txGroupId, creatorShare: split.creatorPayout };
}
