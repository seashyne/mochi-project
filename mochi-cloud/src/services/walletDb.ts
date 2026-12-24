// Wallet and Coin Ledger Database Service for Mochi Coins (MC) Economy.
// Buckets: purchased_balance (cash-backed), promo_balance (non-cashable bonus),
// earned_balance (cashable creator earnings), earned_pending (escrow),
// frozen_balance (refund/chargeback debt that blocks spend and payout).

import {
  Wallet,
  WalletRow,
  CoinLedgerEntry,
  CoinLedgerRow,
  mapWalletRow,
  mapCoinLedgerRow
} from '../models/shop';
import { allocateDebitBuckets, type WalletBucket } from './economyPolicy';
import { debitEarnedBalance, syncUserCoins } from './walletEarnedOps';

export interface CreditCoinsOptions {
  bucket?: WalletBucket;
  entryType?: string;
  idempotencyKey?: string;
  txGroupId?: string;
  counterpartyId?: string;
  isEarned?: boolean;
}

function isUniqueViolation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /UNIQUE|constraint/i.test(message);
}

export async function getOrCreateWallet(db: D1Database, userId: string): Promise<Wallet> {
  const existing = await db
    .prepare('SELECT * FROM wallets WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first<WalletRow>();

  if (existing) {
    return mapWalletRow(existing);
  }

  const now = new Date().toISOString();
  const userRow = await db
    .prepare('SELECT coins FROM users WHERE id = ? LIMIT 1')
    .bind(userId)
    .first<{ coins?: number | null }>();
  const initialBalance =
    typeof userRow?.coins === 'number' && Number.isFinite(userRow.coins)
      ? Math.max(0, Math.floor(userRow.coins))
      : 0;

  // New accounts start at 0 MC. Any non-zero legacy balance
  // (including the legacy 100 MC starter grant) enters promo_balance.
  await db
    .prepare(
      `INSERT OR IGNORE INTO wallets
         (user_id, balance, promo_balance, purchased_balance, earned_balance, frozen_balance, updated_at)
       VALUES (?, ?, ?, 0, 0, 0, ?)`
    )
    .bind(userId, initialBalance, initialBalance, now)
    .run();

  if (initialBalance > 0) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO coin_ledger
           (id, user_id, delta, balance_after, reason, ref_id, created_at, bucket, entry_type, idempotency_key, tx_group_id, counterparty_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'promo', 'promo_grant', ?, NULL, NULL)`
      )
      .bind(
        `led_init_${crypto.randomUUID().slice(0, 12)}`,
        userId,
        initialBalance,
        initialBalance,
        'Starting Balance',
        null,
        now,
        `welcome:${userId}`
      )
      .run();
  }

  const created = await db
    .prepare('SELECT * FROM wallets WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first<WalletRow>();

  if (created) return mapWalletRow(created);
  return {
    userId,
    balance: initialBalance,
    earnedBalance: 0,
    updatedAt: now,
    promoBalance: initialBalance,
    purchasedBalance: 0,
    earnedPending: 0,
    frozenBalance: 0
  };
}

export async function getLedgerEntries(
  db: D1Database,
  userId: string,
  limit = 50
): Promise<CoinLedgerEntry[]> {
  const rows = await db
    .prepare('SELECT * FROM coin_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .bind(userId, Math.min(Math.max(limit, 1), 100))
    .all<CoinLedgerRow>();

  return (rows.results || []).map(mapCoinLedgerRow);
}

interface ResolvedCreditOptions {
  bucket: WalletBucket;
  entryType: string;
  idempotencyKey: string | null;
  txGroupId: string | null;
  counterpartyId: string | null;
}

function resolveCreditOptions(opts?: boolean | CreditCoinsOptions): ResolvedCreditOptions {
  if (typeof opts === 'boolean') {
    const bucket: WalletBucket = opts ? 'earned' : 'promo';
    return { bucket, entryType: bucket === 'earned' ? 'earning' : 'grant', idempotencyKey: null, txGroupId: null, counterpartyId: null };
  }
  const bucket: WalletBucket = opts?.bucket ?? (opts?.isEarned ? 'earned' : 'promo');
  const defaultType = bucket === 'earned' ? 'earning' : bucket === 'purchased' ? 'topup' : 'grant';
  return {
    bucket,
    entryType: opts?.entryType ?? defaultType,
    idempotencyKey: opts?.idempotencyKey ?? null,
    txGroupId: opts?.txGroupId ?? null,
    counterpartyId: opts?.counterpartyId ?? null
  };
}

export async function creditCoins(
  db: D1Database,
  userId: string,
  amount: number,
  reason: string,
  refId?: string,
  opts?: boolean | CreditCoinsOptions
): Promise<{ wallet: Wallet; ledgerEntry: CoinLedgerEntry }> {
  if (amount <= 0) {
    throw new Error('Credit amount must be positive');
  }
  const resolved = resolveCreditOptions(opts);
  const wallet = await getOrCreateWallet(db, userId);
  const now = new Date().toISOString();
  const newBalance = wallet.balance + amount;
  const newEarned = resolved.bucket === 'earned' ? wallet.earnedBalance + amount : wallet.earnedBalance;
  const ledgerId = `led_${crypto.randomUUID().slice(0, 16)}`;

  // Ledger row is written first: the UNIQUE idempotency_key turns duplicate
  // deliveries into a no-op before any balance changes.
  try {
    await db
      .prepare(
        `INSERT INTO coin_ledger
           (id, user_id, delta, balance_after, reason, ref_id, created_at, bucket, entry_type, idempotency_key, tx_group_id, counterparty_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        ledgerId,
        userId,
        amount,
        newBalance,
        reason,
        refId || null,
        now,
        resolved.bucket,
        resolved.entryType,
        resolved.idempotencyKey,
        resolved.txGroupId,
        resolved.counterpartyId
      )
      .run();
  } catch (err) {
    if (resolved.idempotencyKey && isUniqueViolation(err)) {
      const current = await getOrCreateWallet(db, userId);
      return {
        wallet: current,
        ledgerEntry: { id: ledgerId, userId, delta: 0, balanceAfter: current.balance, reason, refId: refId || null, createdAt: now }
      };
    }
    throw err;
  }

  const promoDelta = resolved.bucket === 'promo' ? amount : 0;
  const purchasedDelta = resolved.bucket === 'purchased' ? amount : 0;
  const earnedDelta = resolved.bucket === 'earned' ? amount : 0;
  const res = await db
    .prepare(
      `UPDATE wallets SET balance = balance + ?, promo_balance = promo_balance + ?, purchased_balance = purchased_balance + ?, earned_balance = earned_balance + ?, updated_at = ? WHERE user_id = ?`
    )
    .bind(amount, promoDelta, purchasedDelta, earnedDelta, now, userId)
    .run();
  const changes = (res.meta as { changes?: number } | undefined)?.changes;
  if (typeof changes === 'number' && changes === 0) {
    // Legacy mock databases only understand the absolute update shape.
    await db
      .prepare('UPDATE wallets SET balance = ?, earned_balance = ?, updated_at = ? WHERE user_id = ?')
      .bind(newBalance, newEarned, now, userId)
      .run();
  }
  await syncUserCoins(db, userId, newBalance, now);

  const updated: Wallet = {
    ...wallet,
    balance: newBalance,
    earnedBalance: newEarned,
    promoBalance: wallet.promoBalance + promoDelta,
    purchasedBalance: wallet.purchasedBalance + purchasedDelta,
    updatedAt: now
  };
  return {
    wallet: updated,
    ledgerEntry: { id: ledgerId, userId, delta: amount, balanceAfter: newBalance, reason, refId: refId || null, createdAt: now }
  };
}

export async function debitCoins(
  db: D1Database,
  userId: string,
  amount: number,
  reason: string,
  refId?: string
): Promise<{ wallet: Wallet; ledgerEntry: CoinLedgerEntry }> {
  if (amount <= 0) {
    throw new Error('Debit amount must be positive');
  }

  const wallet = await getOrCreateWallet(db, userId);
  if (wallet.frozenBalance > 0) {
    throw new Error('Wallet is frozen pending refund resolution');
  }
  if (wallet.balance < amount) {
    throw new Error(`Insufficient funds: required ${amount} MC, current balance ${wallet.balance} MC`);
  }

  const now = new Date().toISOString();
  const allocation = allocateDebitBuckets(wallet, amount);
  const newBalance = wallet.balance - amount;
  const newEarned = Math.max(0, wallet.earnedBalance - allocation.earnedUsed);

  const res = await db
    .prepare(
      `UPDATE wallets SET balance = balance - ?, promo_balance = MAX(0, promo_balance - ?), purchased_balance = MAX(0, purchased_balance - ?), earned_balance = MAX(0, earned_balance - ?), updated_at = ? WHERE user_id = ? AND balance >= ? AND frozen_balance = 0`
    )
    .bind(amount, allocation.promoUsed, allocation.purchasedUsed, allocation.earnedUsed, now, userId, amount)
    .run();
  const changes = (res.meta as { changes?: number } | undefined)?.changes;
  if (typeof changes === 'number' && changes === 0) {
    throw new Error(`Insufficient funds: required ${amount} MC, current balance ${wallet.balance} MC`);
  }
  if (changes === undefined) {
    await db
      .prepare('UPDATE wallets SET balance = ?, earned_balance = ?, updated_at = ? WHERE user_id = ?')
      .bind(newBalance, newEarned, now, userId)
      .run();
  }
  await syncUserCoins(db, userId, newBalance, now);

  const ledgerId = `led_${crypto.randomUUID().slice(0, 16)}`;
  await db
    .prepare(
      `INSERT INTO coin_ledger
         (id, user_id, delta, balance_after, reason, ref_id, created_at, bucket, entry_type, tx_group_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'mixed', 'purchase', ?)`
    )
    .bind(ledgerId, userId, -amount, newBalance, reason, refId || null, now, null)
    .run();

  const updated: Wallet = {
    ...wallet,
    balance: newBalance,
    earnedBalance: newEarned,
    promoBalance: Math.max(0, wallet.promoBalance - allocation.promoUsed),
    purchasedBalance: Math.max(0, wallet.purchasedBalance - allocation.purchasedUsed),
    updatedAt: now
  };
  return {
    wallet: updated,
    ledgerEntry: { id: ledgerId, userId, delta: -amount, balanceAfter: newBalance, reason, refId: refId || null, createdAt: now }
  };
}

export async function debitEarnedCoins(
  db: D1Database,
  userId: string,
  amount: number,
  reason: string,
  refId?: string
): Promise<{ wallet: Wallet; ledgerEntry: CoinLedgerEntry }> {
  const wallet = await getOrCreateWallet(db, userId);
  return debitEarnedBalance(db, wallet, amount, reason, refId);
}
