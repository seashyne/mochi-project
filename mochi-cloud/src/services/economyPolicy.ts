// Mochi Economy fee schedule and coin-bucket allocation policy.
// Every revenue surface keeps a platform cut of at least 15% (MIN_PLATFORM_CUT_BPS)
// so creator payouts never exceed 85% of cash-backed coins.

export type EconomyRevenueSource = 'gamepass' | 'devproduct' | 'private_server' | 'marketplace_asset' | 'shop_ugc';

export type WalletBucket = 'purchased' | 'promo' | 'earned';

export const CREATOR_SHARE_BPS = 8500;
export const MIN_PLATFORM_CUT_BPS = 1500;

export const CREATOR_SHARE_BPS_BY_SOURCE: Record<EconomyRevenueSource, number> = {
  gamepass: 8500,
  devproduct: 8500,
  private_server: 8500,
  marketplace_asset: 8500,
  shop_ugc: 8000
};

export function getCreatorShareBps(source: EconomyRevenueSource): number {
  return CREATOR_SHARE_BPS_BY_SOURCE[source] ?? CREATOR_SHARE_BPS;
}

/** Creator share as a 0..1 ratio (e.g. 0.85 for games, 0.8 for UGC). */
export function getCreatorShareRatio(source: EconomyRevenueSource): number {
  return getCreatorShareBps(source) / 10000;
}

export interface RevenueSplitInput {
  priceCoins: number;
  source: EconomyRevenueSource;
  promoUsed?: number;
  cashUsed?: number;
}

export interface RevenueSplit {
  grossCoins: number;
  promoUsed: number;
  cashUsed: number;
  creatorShareBps: number;
  creatorPayout: number;
  platformFee: number;
}

/**
 * Integer split of a sale: only cash-backed coins (purchased + earned) mint
 * creator earnings. Promo coins are burned. Flooring the creator share keeps
 * the platform fee at or above 15% for every price.
 */
export function computeRevenueSplit(input: RevenueSplitInput): RevenueSplit {
  const grossCoins = Math.max(0, Math.floor(input.priceCoins));
  const promoUsed = Math.max(0, Math.min(grossCoins, Math.floor(input.promoUsed ?? 0)));
  const rawCash = input.cashUsed !== undefined ? Math.floor(input.cashUsed) : grossCoins - promoUsed;
  const cashUsed = Math.max(0, Math.min(grossCoins - promoUsed, rawCash));
  const creatorShareBps = Math.max(0, Math.min(10000 - MIN_PLATFORM_CUT_BPS, getCreatorShareBps(input.source)));
  const creatorPayout = Math.floor((cashUsed * creatorShareBps) / 10000);
  const platformFee = cashUsed - creatorPayout;
  return { grossCoins, promoUsed, cashUsed, creatorShareBps, creatorPayout, platformFee };
}

export interface DebitAllocation {
  purchasedUsed: number;
  promoUsed: number;
  earnedUsed: number;
  totalUsed: number;
}

/**
 * Debit priority: purchased_balance -> promo_balance -> earned_balance.
 * Promo coins are spent before cashable creator earnings so withdrawals stay intact.
 */
export function allocateDebitBuckets(
  wallet: { balance: number; purchasedBalance?: number; promoBalance?: number; earnedBalance?: number },
  amount: number
): DebitAllocation {
  const total = Math.max(0, Math.floor(amount));
  const available = Math.max(0, Math.floor(wallet.balance));
  let remaining = Math.min(total, available);
  const purchased = Math.max(0, Math.floor(wallet.purchasedBalance ?? 0));
  const promo = Math.max(0, Math.floor(wallet.promoBalance ?? 0));
  const earned = Math.max(0, Math.floor(wallet.earnedBalance ?? 0));

  const purchasedUsed = Math.min(remaining, purchased);
  remaining -= purchasedUsed;
  const promoUsed = Math.min(remaining, promo);
  remaining -= promoUsed;
  const earnedUsed = Math.min(remaining, earned);
  remaining -= earnedUsed;

  return { purchasedUsed, promoUsed, earnedUsed, totalUsed: purchasedUsed + promoUsed + earnedUsed };
}
