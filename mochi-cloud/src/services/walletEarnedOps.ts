// Earned-balance payout operations for the Mochi Coins economy.
// Kept separate from walletDb.ts to respect the repository's 300-line ceiling.

import { CoinLedgerEntry, Wallet } from '../models/shop';

export async function syncUserCoins(
  db: D1Database,
  userId: string,
  coins: number,
  updatedAt: string
): Promise<void> {
  await db
    .prepare('UPDATE users SET coins = ?, updated_at = ? WHERE id = ?')
    .bind(Math.max(0, Math.floor(coins)), updatedAt, userId)
    .run();
}

export function getChanges(res: D1Result<unknown> | undefined): number | undefined {
  const changes = (res?.meta as { changes?: number } | undefined)?.changes;
  return typeof changes === 'number' ? changes : undefined;
}

/** Debits cashable creator earnings only; promo/purchased buckets are untouched. */
export async function debitEarnedBalance(
  db: D1Database,
  wallet: Wallet,
  amount: number,
  reason: string,
  refId?: string
): Promise<{ wallet: Wallet; ledgerEntry: CoinLedgerEntry }> {
  if (amount <= 0) {
    throw new Error('Payout debit amount must be positive');
  }
  if (wallet.frozenBalance > 0) {
    throw new Error('Wallet is frozen pending refund resolution');
  }
  if (wallet.earnedBalance < amount || wallet.balance < amount) {
    throw new Error(`Insufficient earned balance: required ${amount} MC, earned ${wallet.earnedBalance} MC`);
  }

  const userId = wallet.userId;
  const now = new Date().toISOString();
  const newBalance = wallet.balance - amount;
  const newEarned = wallet.earnedBalance - amount;

  const res = await db
    .prepare(
      `UPDATE wallets SET balance = balance - ?, earned_balance = earned_balance - ?, updated_at = ?
        WHERE user_id = ? AND balance >= ? AND earned_balance >= ? AND frozen_balance = 0`
    )
    .bind(amount, amount, now, userId, amount, amount)
    .run();
  const changes = getChanges(res);
  if (changes === 0) {
    throw new Error(`Insufficient earned balance: required ${amount} MC, earned ${wallet.earnedBalance} MC`);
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
         (id, user_id, delta, balance_after, reason, ref_id, created_at, bucket, entry_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'earned', 'payout')`
    )
    .bind(ledgerId, userId, -amount, newBalance, reason, refId || null, now)
    .run();

  return {
    wallet: { ...wallet, balance: newBalance, earnedBalance: newEarned, updatedAt: now },
    ledgerEntry: {
      id: ledgerId,
      userId,
      delta: -amount,
      balanceAfter: newBalance,
      reason,
      refId: refId || null,
      createdAt: now
    }
  };
}
