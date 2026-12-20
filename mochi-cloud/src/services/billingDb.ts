// D1 persistence for M30 GamePasses, Developer Products, entitlements,
// and creator revenue sharing (85% creator / 15% platform — lower cut than Roblox).

import { findGameByIdOrSlug } from './gameDb';
import { getCreatorShareRatio } from './economyPolicy';
import { settlePurchase } from './revenueSettlement';
import { getGameRevenueSplits } from './revenueSplitsDb';

export type GameProductType = 'gamepass' | 'devproduct';

export const CREATOR_REVENUE_SHARE = getCreatorShareRatio('gamepass');

export interface GameProductRecord {
  id: string;
  gameId: string;
  creatorId: string;
  productType: GameProductType;
  name: string;
  description: string;
  priceCoins: number;
  icon: string;
  active: boolean;
  salesCount: number;
  owned?: boolean;
  createdAt: string;
}

export interface ProductPurchaseReceipt {
  id: string;
  productId: string;
  gameId: string;
  buyerId: string;
  creatorId: string;
  productType: GameProductType;
  priceCoins: number;
  creatorPayout: number;
  platformFee: number;
  createdAt: string;
}

export interface CreatorRevenueSummary {
  totalGrossCoins: number;
  totalCreatorPayout: number;
  totalSales: number;
  byGame: Array<{ gameId: string; salesCount: number; grossCoins: number; creatorPayout: number }>;
  recentSales: ProductPurchaseReceipt[];
}

interface ProductRow {
  id: string;
  game_id: string;
  creator_id: string;
  product_type: GameProductType;
  name: string;
  description: string;
  price_coins: number;
  icon: string;
  active: number;
  sales_count: number;
  created_at: string;
}

function mapProduct(row: ProductRow, ownedIds?: Set<string>): GameProductRecord {
  return {
    id: row.id,
    gameId: row.game_id,
    creatorId: row.creator_id,
    productType: row.product_type,
    name: row.name,
    description: row.description,
    priceCoins: Number(row.price_coins),
    icon: row.icon || 'sparkles',
    active: row.active === 1,
    salesCount: Number(row.sales_count ?? 0),
    owned: ownedIds ? row.product_type === 'gamepass' && ownedIds.has(row.id) : undefined,
    createdAt: row.created_at
  };
}

export async function getOwnedPassIdsForGame(
  db: D1Database,
  userId: string,
  gameId: string
): Promise<string[]> {
  const res = await db
    .prepare(
      `SELECT DISTINCT product_id FROM game_product_purchases
        WHERE buyer_id = ? AND game_id = ? AND product_type = 'gamepass'`
    )
    .bind(userId, gameId)
    .all<{ product_id: string }>();
  return (res.results ?? []).map((r) => r.product_id);
}

export async function listGameProducts(
  db: D1Database,
  gameIdOrSlug: string,
  viewerUserId?: string | null
): Promise<GameProductRecord[] | null> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return null;

  const res = await db
    .prepare(
      `SELECT id, game_id, creator_id, product_type, name, description, price_coins, icon, active, sales_count, created_at
         FROM game_products
        WHERE game_id = ? AND active = 1
        ORDER BY product_type ASC, price_coins ASC, created_at DESC`
    )
    .bind(game.id)
    .all<ProductRow>();

  const ownedIds = viewerUserId
    ? new Set(await getOwnedPassIdsForGame(db, viewerUserId, game.id))
    : undefined;
  return (res.results ?? []).map((row) => mapProduct(row, ownedIds));
}

export async function createGameProduct(
  db: D1Database,
  gameIdOrSlug: string,
  userId: string,
  role: string,
  input: { productType?: string; name?: string; description?: string; priceCoins?: number; icon?: string }
): Promise<{ product?: GameProductRecord; error?: string; status?: 400 | 403 | 404 }> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return { error: 'Game not found', status: 404 };
  if (game.creatorId !== userId && role !== 'admin') {
    return { error: 'Only the game creator can publish game passes or products', status: 403 };
  }

  const productType = input.productType === 'devproduct' ? 'devproduct' : input.productType === 'gamepass' ? 'gamepass' : null;
  if (!productType) return { error: 'productType must be gamepass or devproduct', status: 400 };
  const name = (input.name ?? '').trim().slice(0, 64);
  if (!name) return { error: 'Product name is required', status: 400 };
  const priceCoins = Math.trunc(Number(input.priceCoins ?? 0));
  if (!Number.isFinite(priceCoins) || priceCoins < 1 || priceCoins > 1_000_000) {
    return { error: 'priceCoins must be between 1 and 1,000,000', status: 400 };
  }

  const now = new Date().toISOString();
  const id = `prod_${crypto.randomUUID().slice(0, 12)}`;
  const description = (input.description ?? '').trim().slice(0, 300);
  const icon = (input.icon ?? 'sparkles').trim().slice(0, 32) || 'sparkles';

  await db
    .prepare(
      `INSERT INTO game_products
         (id, game_id, creator_id, product_type, name, description, price_coins, icon, active, sales_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
    )
    .bind(id, game.id, game.creatorId, productType, name, description, priceCoins, icon, now, now)
    .run();

  return {
    product: {
      id,
      gameId: game.id,
      creatorId: game.creatorId,
      productType,
      name,
      description,
      priceCoins,
      icon,
      active: true,
      salesCount: 0,
      createdAt: now
    }
  };
}

export async function purchaseGameProduct(
  db: D1Database,
  buyerId: string,
  productId: string,
  opts: { escrowHoldDays?: number } = {}
): Promise<{ receipt: ProductPurchaseReceipt; balance: number; ownedPassIds: string[] }> {
  const row = await db
    .prepare(
      `SELECT id, game_id, creator_id, product_type, name, description, price_coins, icon, active, sales_count, created_at
         FROM game_products WHERE id = ? AND active = 1 LIMIT 1`
    )
    .bind(productId)
    .first<ProductRow>();

  if (!row) throw new Error('Game product not found or inactive');
  if (row.product_type === 'gamepass') {
    const existing = await db
      .prepare(`SELECT id FROM game_product_purchases WHERE buyer_id = ? AND product_id = ? LIMIT 1`)
      .bind(buyerId, row.id)
      .first<{ id: string }>();
    if (existing) throw new Error('GamePass already owned');
  }

  const priceCoins = Number(row.price_coins);
  const purchaseId = `pur_${crypto.randomUUID().slice(0, 14)}`;
  const now = new Date().toISOString();
  const splits = await getGameRevenueSplits(db, row.game_id);

  const settled = await settlePurchase(db, {
    source: row.product_type,
    buyerId,
    creatorId: row.creator_id,
    priceCoins,
    refId: purchaseId,
    buyerReason: `buy_${row.product_type}:${row.name}`,
    creatorReason: `creator_sale:${row.name}`,
    escrowHoldDays: opts.escrowHoldDays,
    revenueSplits: splits
  });
  const { creatorPayout, platformFee } = settled.split;

  await db
    .prepare(
      `INSERT INTO game_product_purchases
         (id, product_id, game_id, buyer_id, creator_id, product_type, price_coins, creator_payout, platform_fee, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(purchaseId, row.id, row.game_id, buyerId, row.creator_id, row.product_type, priceCoins, creatorPayout, platformFee, now)
    .run();

  await db
    .prepare(`UPDATE game_products SET sales_count = sales_count + 1, updated_at = ? WHERE id = ?`)
    .bind(now, row.id)
    .run();

  const ownedPassIds = await getOwnedPassIdsForGame(db, buyerId, row.game_id);
  return {
    receipt: {
      id: purchaseId, productId: row.id, gameId: row.game_id, buyerId,
      creatorId: row.creator_id, productType: row.product_type,
      priceCoins, creatorPayout, platformFee, createdAt: now
    },
    balance: settled.buyerBalance,
    ownedPassIds
  };
}

export async function getCreatorRevenueSummary(
  db: D1Database,
  creatorId: string
): Promise<CreatorRevenueSummary> {
  const agg = await db
    .prepare(
      `SELECT game_id, COUNT(*) AS sales_count,
              COALESCE(SUM(price_coins), 0) AS gross_coins,
              COALESCE(SUM(creator_payout), 0) AS creator_payout
         FROM game_product_purchases
        WHERE creator_id = ?
        GROUP BY game_id`
    )
    .bind(creatorId)
    .all<{ game_id: string; sales_count: number; gross_coins: number; creator_payout: number }>();

  const recent = await db
    .prepare(
      `SELECT id, product_id, game_id, buyer_id, creator_id, product_type, price_coins, creator_payout, platform_fee, created_at
         FROM game_product_purchases
        WHERE creator_id = ?
        ORDER BY created_at DESC LIMIT 20`
    )
    .bind(creatorId)
    .all<{
      id: string; product_id: string; game_id: string; buyer_id: string; creator_id: string;
      product_type: GameProductType; price_coins: number; creator_payout: number; platform_fee: number; created_at: string;
    }>();

  const byGame = (agg.results ?? []).map((r) => ({
    gameId: r.game_id,
    salesCount: Number(r.sales_count ?? 0),
    grossCoins: Number(r.gross_coins ?? 0),
    creatorPayout: Number(r.creator_payout ?? 0)
  }));

  return {
    totalGrossCoins: byGame.reduce((acc, g) => acc + g.grossCoins, 0),
    totalCreatorPayout: byGame.reduce((acc, g) => acc + g.creatorPayout, 0),
    totalSales: byGame.reduce((acc, g) => acc + g.salesCount, 0),
    byGame,
    recentSales: (recent.results ?? []).map((r) => ({
      id: r.id, productId: r.product_id, gameId: r.game_id, buyerId: r.buyer_id,
      creatorId: r.creator_id, productType: r.product_type,
      priceCoins: Number(r.price_coins), creatorPayout: Number(r.creator_payout),
      platformFee: Number(r.platform_fee), createdAt: r.created_at
    }))
  };
}
