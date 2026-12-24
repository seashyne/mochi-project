// D1 persistence for game revenue splits shared between co-creators or M39 groups.
// A configured split set must sum to exactly 10000 basis points (100%).

import { findGameByIdOrSlug } from './gameDb';

export interface RevenueSplitEntry {
  beneficiaryId: string;
  shareBps: number;
}

interface SplitRow {
  beneficiary_id: string;
  share_bps: number;
}

export async function getGameRevenueSplits(db: D1Database, gameId: string): Promise<RevenueSplitEntry[]> {
  const res = await db
    .prepare('SELECT beneficiary_id, share_bps FROM game_revenue_splits WHERE game_id = ? ORDER BY share_bps DESC, beneficiary_id ASC')
    .bind(gameId)
    .all<SplitRow>();
  return (res.results ?? []).map((row) => ({
    beneficiaryId: row.beneficiary_id,
    shareBps: Number(row.share_bps)
  }));
}

function validateSplits(raw: RevenueSplitEntry[]): { entries?: RevenueSplitEntry[]; error?: string } {
  if (!Array.isArray(raw)) return { error: 'splits must be an array' };
  const seen = new Set<string>();
  const entries: RevenueSplitEntry[] = [];
  let total = 0;
  for (const item of raw) {
    const beneficiaryId = String(item?.beneficiaryId ?? '').trim();
    const shareBps = Math.floor(Number(item?.shareBps));
    if (!beneficiaryId) return { error: 'Each split needs a beneficiaryId' };
    if (seen.has(beneficiaryId)) return { error: `Duplicate beneficiary: ${beneficiaryId}` };
    if (!Number.isFinite(shareBps) || shareBps <= 0 || shareBps > 10000) {
      return { error: 'shareBps must be between 1 and 10000' };
    }
    seen.add(beneficiaryId);
    entries.push({ beneficiaryId, shareBps });
    total += shareBps;
  }
  if (entries.length > 0 && total !== 10000) {
    return { error: `Revenue splits must sum to 10000 bps (received ${total})` };
  }
  return { entries };
}

export async function setGameRevenueSplits(
  db: D1Database,
  gameIdOrSlug: string,
  userId: string,
  role: string,
  splits: RevenueSplitEntry[]
): Promise<{ splits?: RevenueSplitEntry[]; error?: string; status?: 400 | 403 | 404 }> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return { error: 'Game not found', status: 404 };
  if (game.creatorId !== userId && role !== 'admin') {
    return { error: 'Only the game creator can configure revenue splits', status: 403 };
  }
  const validated = validateSplits(splits);
  if (!validated.entries) return { error: validated.error, status: 400 };

  const now = new Date().toISOString();
  await db.prepare('DELETE FROM game_revenue_splits WHERE game_id = ?').bind(game.id).run();
  for (const entry of validated.entries) {
    await db
      .prepare(
        `INSERT INTO game_revenue_splits (game_id, beneficiary_id, share_bps, updated_at)
         VALUES (?, ?, ?, ?)`
      )
      .bind(game.id, entry.beneficiaryId, entry.shareBps, now)
      .run();
  }
  return { splits: validated.entries };
}

/**
 * Splits a creator payout across configured beneficiaries using the
 * largest-remainder method so integer coins always sum to the original total.
 */
export function allocateCreatorPayout(
  totalCoins: number,
  splits: RevenueSplitEntry[] | undefined,
  fallbackCreatorId: string
): Array<{ creatorId: string; amountCoins: number }> {
  const total = Math.max(0, Math.floor(totalCoins));
  if (total === 0) return [];
  const valid = (splits ?? []).filter((s) => s.beneficiaryId && s.shareBps > 0);
  const sumBps = valid.reduce((acc, s) => acc + s.shareBps, 0);
  if (valid.length === 0 || sumBps !== 10000) {
    return [{ creatorId: fallbackCreatorId, amountCoins: total }];
  }
  const exact = valid.map((s) => (total * s.shareBps) / 10000);
  const floors = exact.map((value) => Math.floor(value));
  let remainder = total - floors.reduce((acc, value) => acc + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - floors[index] }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let i = 0; i < order.length && remainder > 0; i += 1, remainder -= 1) {
    floors[order[i].index] += 1;
  }
  return valid
    .map((s, index) => ({ creatorId: s.beneficiaryId, amountCoins: floors[index] }))
    .filter((entry) => entry.amountCoins > 0);
}
