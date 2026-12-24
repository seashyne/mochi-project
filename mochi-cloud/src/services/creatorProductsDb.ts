// Creator GamePass & DevProduct management queries (list all including paused, update/toggle).

import { findGameByIdOrSlug } from './gameDb';
import type { GameProductRecord, GameProductType } from './billingDb';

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

function mapProductRow(row: ProductRow): GameProductRecord {
  return {
    id: row.id,
    gameId: row.game_id,
    creatorId: row.creator_id,
    productType: row.product_type,
    name: row.name,
    description: row.description,
    priceCoins: Number(row.price_coins),
    icon: row.icon || 'sparkles',
    active: Number(row.active) === 1,
    salesCount: Number(row.sales_count ?? 0),
    createdAt: row.created_at
  };
}

export async function listCreatorGameProducts(
  db: D1Database,
  gameIdOrSlug: string,
  userId: string,
  role: string
): Promise<{ products?: GameProductRecord[]; gameId?: string; error?: string; status?: 403 | 404 }> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return { error: 'Game not found', status: 404 };
  if (game.creatorId !== userId && role !== 'admin') {
    return { error: 'Only the game creator can manage products', status: 403 };
  }
  const res = await db
    .prepare(
      `SELECT id, game_id, creator_id, product_type, name, description, price_coins, icon, active, sales_count, created_at
         FROM game_products
        WHERE game_id = ?
        ORDER BY active DESC, product_type ASC, price_coins ASC, created_at DESC`
    )
    .bind(game.id)
    .all<ProductRow>();
  return { gameId: game.id, products: (res.results ?? []).map(mapProductRow) };
}

export async function updateGameProduct(
  db: D1Database,
  productId: string,
  userId: string,
  role: string,
  patch: { name?: string; description?: string; priceCoins?: number; icon?: string; active?: boolean }
): Promise<{ product?: GameProductRecord; error?: string; status?: 400 | 403 | 404 }> {
  const existing = await db
    .prepare(
      `SELECT id, game_id, creator_id, product_type, name, description, price_coins, icon, active, sales_count, created_at
         FROM game_products WHERE id = ? LIMIT 1`
    )
    .bind(productId)
    .first<ProductRow>();
  if (!existing) return { error: 'Game product not found', status: 404 };
  if (existing.creator_id !== userId && role !== 'admin') {
    return { error: 'Only the game creator can edit this product', status: 403 };
  }

  const name = patch.name !== undefined ? patch.name.trim().slice(0, 64) : existing.name;
  if (!name) return { error: 'Product name is required', status: 400 };
  const description = patch.description !== undefined ? patch.description.trim().slice(0, 300) : existing.description;
  const priceCoins = patch.priceCoins !== undefined ? Math.trunc(Number(patch.priceCoins)) : Number(existing.price_coins);
  if (!Number.isFinite(priceCoins) || priceCoins < 1 || priceCoins > 1_000_000) {
    return { error: 'priceCoins must be between 1 and 1,000,000', status: 400 };
  }
  const icon = patch.icon !== undefined ? (patch.icon.trim().slice(0, 32) || 'sparkles') : (existing.icon || 'sparkles');
  const active = patch.active !== undefined ? (patch.active ? 1 : 0) : Number(existing.active);
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE game_products
          SET name = ?, description = ?, price_coins = ?, icon = ?, active = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(name, description, priceCoins, icon, active, now, existing.id)
    .run();

  return {
    product: mapProductRow({
      ...existing,
      name,
      description,
      price_coins: priceCoins,
      icon,
      active
    })
  };
}
