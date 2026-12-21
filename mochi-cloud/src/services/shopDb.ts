// Shop and Inventory Database Operations with Revenue Sharing and Ownership Checks

import {
  ShopItem,
  ShopItemRow,
  InventoryItem,
  InventoryRow,
  mapShopItemRow,
  mapInventoryRow,
  CosmeticSlot
} from '../models/shop';
import { getOrCreateWallet } from './walletDb';
import { settlePurchase } from './revenueSettlement';
import { grantWearableReadAfterPurchase } from './avatarAssetDb';
import { getPlusStatus } from './socialContentDb';

export interface ListShopOptions {
  slot?: CosmeticSlot | string;
  includeThemes?: boolean;
  status?: string;
  query?: string;
  sort?: 'popular' | 'newest' | 'price_asc' | 'price_desc';
  limit?: number;
  featuredOnly?: boolean;
}

export async function listShopItems(db: D1Database, options: ListShopOptions = {}): Promise<ShopItem[]> {
  const status = options.status || 'approved';
  const limit = Math.min(Math.max(options.limit || 30, 1), 60);

  let sql = 'SELECT si.*, aa.primitive_style, aa.color FROM shop_items si LEFT JOIN avatar_assets aa ON aa.asset_id = si.id WHERE si.status = ?';
  const bindings: unknown[] = [status];

  if (options.featuredOnly) sql += ' AND si.featured = 1';

  if (options.slot) {
    sql += ' AND si.slot = ?';
    bindings.push(options.slot);
  } else if (!options.includeThemes) {
    // Keep platform UI themes isolated to Theme Store (?slot=theme) so they do not mix with avatar gear.
    sql += ' AND si.slot != ?';
    bindings.push('theme');
  }

  if (options.query && options.query.trim().length > 0) {
    sql += ' AND (si.name LIKE ? OR si.description LIKE ?)';
    const pattern = `%${options.query.trim()}%`;
    bindings.push(pattern, pattern);
  }

  if (options.sort === 'newest') {
    sql += ' ORDER BY si.created_at DESC';
  } else if (options.sort === 'price_asc') {
    sql += ' ORDER BY si.price ASC, si.sales DESC';
  } else if (options.sort === 'price_desc') {
    sql += ' ORDER BY si.price DESC, si.sales DESC';
  } else {
    // Default: popular (sales DESC)
    sql += ' ORDER BY si.sales DESC, si.created_at DESC';
  }

  sql += ' LIMIT ?';
  bindings.push(limit);

  const res = await db.prepare(sql).bind(...bindings).all<ShopItemRow>();
  return (res.results || []).map(mapShopItemRow);
}

export async function getShopItemById(db: D1Database, id: string): Promise<ShopItem | null> {
  const row = await db
    .prepare('SELECT si.*, aa.primitive_style, aa.color FROM shop_items si LEFT JOIN avatar_assets aa ON aa.asset_id = si.id WHERE si.id = ? LIMIT 1')
    .bind(id)
    .first<ShopItemRow>();
  return row ? mapShopItemRow(row) : null;
}

export async function isItemOwned(db: D1Database, userId: string, itemId: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT user_id FROM inventory WHERE user_id = ? AND item_id = ? LIMIT 1')
    .bind(userId, itemId)
    .first();
  return Boolean(row);
}

export async function getUserInventory(db: D1Database, userId: string): Promise<InventoryItem[]> {
  const rows = await db
    .prepare(
      `SELECT inv.user_id, inv.item_id, inv.acquired_at, inv.price_paid,
              s.creator_id, s.slot, s.name, s.description, s.price, s.status, s.asset_key, s.thumb_key, s.sales, s.created_at, s.updated_at,
              aa.primitive_style, aa.color
       FROM inventory inv
       LEFT JOIN shop_items s ON inv.item_id = s.id
       LEFT JOIN avatar_assets aa ON aa.asset_id = inv.item_id
       WHERE inv.user_id = ?
       ORDER BY inv.acquired_at DESC`
    )
    .bind(userId)
    .all<InventoryRow & Partial<ShopItemRow>>();

  return (rows.results || []).map((r) => {
    const inv = mapInventoryRow(r);
    if (r.name && r.slot) {
      inv.item = mapShopItemRow(r as ShopItemRow);
    }
    return inv;
  });
}

export async function purchaseShopItem(
  db: D1Database,
  userId: string,
  itemId: string,
  opts: { escrowHoldDays?: number } = {}
): Promise<{ inventoryItem: InventoryItem; balance: number }> {
  const item = await getShopItemById(db, itemId);
  if (!item) {
    throw new Error('Item not found in shop');
  }
  if (item.status !== 'approved') {
    throw new Error('Item is not available for purchase');
  }

  // A delisted or blocked wearable cannot be bought even though its shop row
  // still says approved: the registry status is the moderation source of truth.
  const registry = await db
    .prepare('SELECT status FROM avatar_assets WHERE asset_id = ? LIMIT 1')
    .bind(itemId)
    .first<{ status: string }>();
  if (registry && registry.status !== 'active') {
    throw new Error('Item is not available for purchase');
  }

  const alreadyOwned = await isItemOwned(db, userId, itemId);
  if (alreadyOwned) {
    throw new Error('Item is already owned in your inventory');
  }

  const now = new Date().toISOString();
  let updatedBalance = 0;
  let effectivePrice = item.price;

  // Active Mochi Plus members unlock every platform theme for free (0 MC).
  if (item.slot === 'theme' && effectivePrice > 0) {
    try {
      const plus = await getPlusStatus(db, userId);
      if (plus.active) effectivePrice = 0;
    } catch {
      // Fall back to the standard price if social_plus is unavailable.
    }
  }

  if (effectivePrice > 0) {
    // UGC sales settle at the 80% avatar-shop share (20% platform fee). Promo
    // coins burn without minting cashable earnings for the seller.
    const creatorRow = item.creatorId
      ? await db
          .prepare('SELECT role FROM users WHERE id = ? LIMIT 1')
          .bind(item.creatorId)
          .first<{ role?: string | null }>()
      : null;
    const isAdminCreator = creatorRow?.role === 'admin' || item.creatorId === 'system';

    const settled = await settlePurchase(db, {
      source: 'shop_ugc',
      buyerId: userId,
      creatorId: item.creatorId || null,
      priceCoins: effectivePrice,
      refId: item.id,
      buyerReason: `Shop Purchase: ${item.name}`,
      creatorReason: `UGC Revenue Share: ${item.name}`,
      skipCreatorPayout: isAdminCreator,
      escrowHoldDays: opts.escrowHoldDays
    });
    updatedBalance = settled.buyerBalance;
  } else {
    const wallet = await getOrCreateWallet(db, userId);
    updatedBalance = wallet.balance;
  }

  await db
    .prepare(
      'INSERT INTO inventory (user_id, item_id, acquired_at, price_paid) VALUES (?, ?, ?, ?)'
    )
    .bind(userId, itemId, now, effectivePrice)
    .run();

  await db
    .prepare('UPDATE shop_items SET sales = sales + 1 WHERE id = ?')
    .bind(itemId)
    .run();

  await grantWearableReadAfterPurchase(db, userId, itemId, now);

  const inventoryItem: InventoryItem = {
    userId,
    itemId,
    acquiredAt: now,
    pricePaid: effectivePrice,
    item
  };

  return { inventoryItem, balance: updatedBalance };
}

export async function createShopItem(
  db: D1Database,
  data: Omit<ShopItem, 'sales' | 'createdAt' | 'updatedAt' | 'featured'>
): Promise<ShopItem> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.id,
      data.creatorId,
      data.slot,
      data.name,
      data.description || null,
      data.price,
      data.status,
      data.assetKey || null,
      data.thumbKey || null,
      0,
      now,
      now
    )
    .run();

  return { ...data, sales: 0, createdAt: now, updatedAt: now, featured: false };
}
