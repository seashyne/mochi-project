// Aggregated Creator Analytics Dashboard queries (D1):
// revenue series, per-game telemetry/sales breakdown, wallet earned/escrow balances, and recent sales.

import { getCreatorShareBps } from './economyPolicy';
import type { GameProductType } from './billingDb';

export interface CreatorGameAnalytics {
  gameId: string;
  slug: string;
  title: string;
  status: string;
  playCount: number;
  productCount: number;
  salesCount: number;
  grossCoins: number;
  creatorPayout: number;
  sessions: number;
  avgFps: number;
  avgSessionSeconds: number;
  crashes: number;
}

export interface CreatorDailyPoint {
  date: string;
  grossCoins: number;
  creatorPayout: number;
  salesCount: number;
}

export interface CreatorRecentSale {
  id: string;
  productId: string;
  productName: string;
  gameId: string;
  gameTitle: string;
  productType: GameProductType;
  priceCoins: number;
  creatorPayout: number;
  platformFee: number;
  createdAt: string;
}

export interface CreatorAnalyticsDashboard {
  creatorSharePercent: number;
  wallet: {
    balance: number;
    earnedBalance: number;
    earnedPending: number;
  };
  totals: {
    publishedGames: number;
    totalPlays: number;
    totalSessions: number;
    avgFps: number;
    avgSessionSeconds: number;
    totalCrashes: number;
    totalGrossCoins: number;
    totalCreatorPayout: number;
    totalPlatformFee: number;
    totalSales: number;
    gamePassSales: number;
    devProductSales: number;
  };
  dailySeries: CreatorDailyPoint[];
  games: CreatorGameAnalytics[];
  recentSales: CreatorRecentSale[];
}

function buildDateWindow(days: number): string[] {
  const clamped = Math.max(7, Math.min(30, Math.trunc(days)));
  const out: string[] = [];
  const today = new Date();
  for (let i = clamped - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function parseJsonSafe(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function getCreatorAnalyticsDashboard(
  db: D1Database,
  creatorId: string,
  days = 14
): Promise<CreatorAnalyticsDashboard> {
  const gamesRes = await db
    .prepare(`SELECT id, slug, title, status, play_count FROM games WHERE creator_id = ? ORDER BY updated_at DESC`)
    .bind(creatorId)
    .all<{ id: string; slug: string; title: string; status: string; play_count: number }>();
  const gameRows = gamesRes.results ?? [];

  const walletRow = await db
    .prepare(`SELECT balance, earned_balance, earned_pending FROM wallets WHERE user_id = ? LIMIT 1`)
    .bind(creatorId)
    .first<{ balance?: number; earned_balance?: number; earned_pending?: number }>()
    .catch(() => null);

  const productsRes = await db
    .prepare(`SELECT id, game_id, name FROM game_products WHERE creator_id = ?`)
    .bind(creatorId)
    .all<{ id: string; game_id: string; name: string }>();
  const productNameById = new Map<string, string>();
  const productCountByGame = new Map<string, number>();
  for (const p of productsRes.results ?? []) {
    productNameById.set(p.id, p.name);
    productCountByGame.set(p.game_id, (productCountByGame.get(p.game_id) ?? 0) + 1);
  }

  const purchasesRes = await db
    .prepare(
      `SELECT id, product_id, game_id, product_type, price_coins, creator_payout, platform_fee, created_at
         FROM game_product_purchases
        WHERE creator_id = ?
        ORDER BY created_at DESC`
    )
    .bind(creatorId)
    .all<{
      id: string; product_id: string; game_id: string; product_type: GameProductType;
      price_coins: number; creator_payout: number; platform_fee: number; created_at: string;
    }>();
  const purchases = purchasesRes.results ?? [];

  const dateKeys = buildDateWindow(days);
  const dailyMap = new Map<string, CreatorDailyPoint>(
    dateKeys.map((date) => [date, { date, grossCoins: 0, creatorPayout: 0, salesCount: 0 }])
  );
  const salesByGame = new Map<string, { salesCount: number; grossCoins: number; creatorPayout: number }>();

  let totalGrossCoins = 0;
  let totalCreatorPayout = 0;
  let totalPlatformFee = 0;
  let gamePassSales = 0;
  let devProductSales = 0;

  for (const pur of purchases) {
    const gross = Number(pur.price_coins ?? 0);
    const payout = Number(pur.creator_payout ?? 0);
    const fee = Number(pur.platform_fee ?? 0);
    totalGrossCoins += gross;
    totalCreatorPayout += payout;
    totalPlatformFee += fee;
    if (pur.product_type === 'devproduct') devProductSales += 1;
    else gamePassSales += 1;

    const gAgg = salesByGame.get(pur.game_id) ?? { salesCount: 0, grossCoins: 0, creatorPayout: 0 };
    gAgg.salesCount += 1;
    gAgg.grossCoins += gross;
    gAgg.creatorPayout += payout;
    salesByGame.set(pur.game_id, gAgg);

    const day = String(pur.created_at ?? '').slice(0, 10);
    const pt = dailyMap.get(day);
    if (pt) {
      pt.grossCoins += gross;
      pt.creatorPayout += payout;
      pt.salesCount += 1;
    }
  }

  const gameTitleById = new Map<string, string>(gameRows.map((g) => [g.id, g.title]));
  const gameLookup = new Map<string, string>();
  for (const g of gameRows) {
    gameLookup.set(g.id, g.id);
    if (g.slug) gameLookup.set(g.slug, g.id);
  }

  const telemetryByGame = new Map<string, { sessions: number; secSum: number; fpsSum: number; fpsCount: number; crashes: number }>();
  if (gameRows.length > 0) {
    const keys = Array.from(gameLookup.keys());
    const placeholders = keys.map(() => '?').join(', ');
    const telRes = await db
      .prepare(`SELECT game_id, kind, payload_json FROM telemetry_events WHERE game_id IN (${placeholders})`)
      .bind(...keys)
      .all<{ game_id: string; kind: string; payload_json: string }>()
      .catch(() => ({ results: [] }));
    for (const row of telRes.results ?? []) {
      const canonical = gameLookup.get(row.game_id);
      if (!canonical) continue;
      const bucket = telemetryByGame.get(canonical) ?? { sessions: 0, secSum: 0, fpsSum: 0, fpsCount: 0, crashes: 0 };
      const payload = parseJsonSafe(row.payload_json);
      if (row.kind === 'fps') {
        const fps = Number(payload.fps ?? payload.value);
        if (Number.isFinite(fps) && fps > 0) { bucket.fpsSum += fps; bucket.fpsCount += 1; }
      } else if (row.kind === 'session_end') {
        bucket.sessions += 1;
        const sec = Number(payload.seconds ?? payload.durationSeconds ?? payload.duration ?? 0);
        if (Number.isFinite(sec) && sec > 0) bucket.secSum += sec;
      } else if (row.kind === 'crash') {
        bucket.crashes += 1;
      }
      telemetryByGame.set(canonical, bucket);
    }
  }

  let totalPlays = 0;
  let totalSessions = 0;
  let totalSecSum = 0;
  let totalFpsSum = 0;
  let totalFpsCount = 0;
  let totalCrashes = 0;

  const games: CreatorGameAnalytics[] = gameRows.map((g) => {
    const s = salesByGame.get(g.id) ?? { salesCount: 0, grossCoins: 0, creatorPayout: 0 };
    const t = telemetryByGame.get(g.id) ?? { sessions: 0, secSum: 0, fpsSum: 0, fpsCount: 0, crashes: 0 };
    const playCount = Number(g.play_count ?? 0);
    totalPlays += playCount;
    totalSessions += t.sessions;
    totalSecSum += t.secSum;
    totalFpsSum += t.fpsSum;
    totalFpsCount += t.fpsCount;
    totalCrashes += t.crashes;
    return {
      gameId: g.id,
      slug: g.slug,
      title: g.title,
      status: g.status,
      playCount,
      productCount: productCountByGame.get(g.id) ?? 0,
      salesCount: s.salesCount,
      grossCoins: s.grossCoins,
      creatorPayout: s.creatorPayout,
      sessions: t.sessions,
      avgFps: t.fpsCount > 0 ? Math.round(t.fpsSum / t.fpsCount) : 0,
      avgSessionSeconds: t.sessions > 0 ? Math.round(t.secSum / t.sessions) : 0,
      crashes: t.crashes
    };
  });

  return {
    creatorSharePercent: Math.round(getCreatorShareBps('gamepass') / 100),
    wallet: {
      balance: Number(walletRow?.balance ?? 0),
      earnedBalance: Number(walletRow?.earned_balance ?? 0),
      earnedPending: Number(walletRow?.earned_pending ?? 0)
    },
    totals: {
      publishedGames: gameRows.filter((g) => g.status === 'published').length,
      totalPlays,
      totalSessions,
      avgFps: totalFpsCount > 0 ? Math.round(totalFpsSum / totalFpsCount) : 0,
      avgSessionSeconds: totalSessions > 0 ? Math.round(totalSecSum / totalSessions) : 0,
      totalCrashes,
      totalGrossCoins,
      totalCreatorPayout,
      totalPlatformFee,
      totalSales: purchases.length,
      gamePassSales,
      devProductSales
    },
    dailySeries: dateKeys.map((d) => dailyMap.get(d)!),
    games,
    recentSales: purchases.slice(0, 25).map((r) => ({
      id: r.id,
      productId: r.product_id,
      productName: productNameById.get(r.product_id) ?? r.product_id,
      gameId: r.game_id,
      gameTitle: gameTitleById.get(r.game_id) ?? r.game_id,
      productType: r.product_type,
      priceCoins: Number(r.price_coins),
      creatorPayout: Number(r.creator_payout),
      platformFee: Number(r.platform_fee),
      createdAt: r.created_at
    }))
  };
}
