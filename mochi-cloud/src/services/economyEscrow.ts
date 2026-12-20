// Durable 14-day creator escrow: pending creator earnings wait for chargeback /
// fraud review before the Worker Cron moves them into earned_balance.

import type { EconomyRevenueSource } from './economyPolicy';

export type EscrowStatus = 'pending' | 'released' | 'reversed';

export interface EscrowEntry {
  id: string;
  txGroupId: string;
  creatorId: string;
  source: EconomyRevenueSource;
  refId: string;
  amountCoins: number;
  status: EscrowStatus;
  releaseAt: string;
  createdAt: string;
  releasedAt: string | null;
}

interface EscrowRow {
  id: string;
  tx_group_id: string;
  creator_id: string;
  source: EconomyRevenueSource;
  ref_id: string;
  amount_coins: number;
  status: EscrowStatus;
  release_at: string;
  created_at: string;
  released_at: string | null;
}

const DEFAULT_ESCROW_DAYS = 14;

function mapEscrow(row: EscrowRow): EscrowEntry {
  return {
    id: row.id,
    txGroupId: row.tx_group_id,
    creatorId: row.creator_id,
    source: row.source,
    refId: row.ref_id,
    amountCoins: Number(row.amount_coins),
    status: row.status,
    releaseAt: row.release_at,
    createdAt: row.created_at,
    releasedAt: row.released_at
  };
}

export function resolveEscrowDays(env: { ESCROW_HOLD_DAYS?: string } | undefined): number {
  const raw = Number(env?.ESCROW_HOLD_DAYS);
  if (Number.isFinite(raw) && raw >= 0 && raw <= 90) return Math.floor(raw);
  return DEFAULT_ESCROW_DAYS;
}

export async function createEscrowEntries(
  db: D1Database,
  input: {
    txGroupId: string;
    source: EconomyRevenueSource;
    refId: string;
    entries: Array<{ creatorId: string; amountCoins: number }>;
    holdDays: number;
  }
): Promise<EscrowEntry[]> {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const holdMs = Math.max(0, Math.floor(input.holdDays)) * 86_400_000;
  const releaseAt = new Date(nowMs + holdMs).toISOString();
  const created: EscrowEntry[] = [];

  for (const entry of input.entries) {
    const amount = Math.floor(entry.amountCoins);
    if (!entry.creatorId || amount <= 0) continue;
    const id = `esc_${crypto.randomUUID().slice(0, 16)}`;
    await db
      .prepare(
        `INSERT INTO creator_escrow_entries
           (id, tx_group_id, creator_id, source, ref_id, amount_coins, status, release_at, created_at, released_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL)`
      )
      .bind(id, input.txGroupId, entry.creatorId, input.source, input.refId, amount, releaseAt, now)
      .run();
    await db
      .prepare('UPDATE wallets SET earned_pending = earned_pending + ?, updated_at = ? WHERE user_id = ?')
      .bind(amount, now, entry.creatorId)
      .run();
    created.push({
      id,
      txGroupId: input.txGroupId,
      creatorId: entry.creatorId,
      source: input.source,
      refId: input.refId,
      amountCoins: amount,
      status: 'pending',
      releaseAt,
      createdAt: now,
      releasedAt: null
    });
  }
  return created;
}

export async function listCreatorEscrow(db: D1Database, creatorId: string, limit = 50): Promise<EscrowEntry[]> {
  const res = await db
    .prepare('SELECT * FROM creator_escrow_entries WHERE creator_id = ? ORDER BY created_at DESC LIMIT ?')
    .bind(creatorId, Math.max(1, Math.min(100, limit)))
    .all<EscrowRow>();
  return (res.results ?? []).map(mapEscrow);
}

export async function releaseMatureEscrow(
  db: D1Database,
  now = new Date()
): Promise<{ releasedCount: number; releasedCoins: number }> {
  const nowIso = now.toISOString();
  const due = await db
    .prepare(`SELECT * FROM creator_escrow_entries WHERE status = 'pending' AND release_at <= ? ORDER BY release_at ASC LIMIT 200`)
    .bind(nowIso)
    .all<EscrowRow>();
  const rows = due.results ?? [];
  let releasedCount = 0;
  let releasedCoins = 0;

  for (const row of rows) {
    const amount = Number(row.amount_coins);
    if (amount <= 0) continue;
    const claim = await db
      .prepare(`UPDATE creator_escrow_entries SET status = 'released', released_at = ? WHERE id = ? AND status = 'pending'`)
      .bind(nowIso, row.id)
      .run();
    const changes = (claim.meta as { changes?: number } | undefined)?.changes;
    if (typeof changes === 'number' && changes === 0) continue;

    const { creditCoins } = await import('./walletDb');
    await creditCoins(db, row.creator_id, amount, 'Creator escrow release', row.ref_id, {
      bucket: 'earned',
      entryType: 'escrow_release',
      idempotencyKey: `escrow_release:${row.id}`,
      txGroupId: row.tx_group_id
    });
    await db
      .prepare('UPDATE wallets SET earned_pending = MAX(0, earned_pending - ?), updated_at = ? WHERE user_id = ?')
      .bind(amount, nowIso, row.creator_id)
      .run();
    releasedCount += 1;
    releasedCoins += amount;
  }

  return { releasedCount, releasedCoins };
}

export async function reverseEscrowByTxGroup(db: D1Database, txGroupId: string): Promise<number> {
  const pending = await db
    .prepare(`SELECT * FROM creator_escrow_entries WHERE tx_group_id = ? AND status = 'pending'`)
    .bind(txGroupId)
    .all<EscrowRow>();
  const rows = pending.results ?? [];
  const now = new Date().toISOString();
  let reversed = 0;
  for (const row of rows) {
    const amount = Number(row.amount_coins);
    const res = await db
      .prepare(`UPDATE creator_escrow_entries SET status = 'reversed' WHERE id = ? AND status = 'pending'`)
      .bind(row.id)
      .run();
    const changes = (res.meta as { changes?: number } | undefined)?.changes;
    if (typeof changes === 'number' && changes === 0) continue;
    await db
      .prepare('UPDATE wallets SET earned_pending = MAX(0, earned_pending - ?), updated_at = ? WHERE user_id = ?')
      .bind(amount, now, row.creator_id)
      .run();
    reversed += 1;
  }
  return reversed;
}

export async function reverseEscrowByBuyer(db: D1Database, buyerId: string): Promise<number> {
  const ledger = await db
    .prepare('SELECT DISTINCT tx_group_id FROM platform_revenue_ledger WHERE buyer_id = ?')
    .bind(buyerId)
    .all<{ tx_group_id: string }>();
  let reversed = 0;
  for (const row of ledger.results ?? []) {
    reversed += await reverseEscrowByTxGroup(db, row.tx_group_id);
  }
  return reversed;
}
