// Developer product (DevProduct) receipt queue for the ProcessReceipt pattern:
// a purchase is recorded as delivery_status='pending' until the buyer confirms
// delivery, and acknowledgement is idempotent.

export interface PendingDevProductReceipt {
  id: string;
  productId: string;
  gameId: string;
  buyerId: string;
  creatorId: string;
  productType: string;
  priceCoins: number;
  creatorPayout: number;
  platformFee: number;
  deliveryStatus: string;
  createdAt: string;
}

interface ReceiptRow {
  id: string;
  product_id: string;
  game_id: string;
  buyer_id: string;
  creator_id: string;
  product_type: string;
  price_coins: number;
  creator_payout: number;
  platform_fee: number;
  delivery_status?: string | null;
  created_at: string;
}

function mapReceipt(row: ReceiptRow): PendingDevProductReceipt {
  return {
    id: row.id,
    productId: row.product_id,
    gameId: row.game_id,
    buyerId: row.buyer_id,
    creatorId: row.creator_id,
    productType: row.product_type,
    priceCoins: Number(row.price_coins),
    creatorPayout: Number(row.creator_payout ?? 0),
    platformFee: Number(row.platform_fee ?? 0),
    deliveryStatus: row.delivery_status ?? 'pending',
    createdAt: row.created_at
  };
}

export async function listPendingDevProductReceipts(
  db: D1Database,
  gameId: string,
  buyerId: string
): Promise<PendingDevProductReceipt[]> {
  const res = await db
    .prepare(
      `SELECT id, product_id, game_id, buyer_id, creator_id, product_type, price_coins, creator_payout, platform_fee, delivery_status, created_at
         FROM game_product_purchases
        WHERE game_id = ? AND buyer_id = ? AND product_type = 'devproduct' AND delivery_status = 'pending'
        ORDER BY created_at DESC LIMIT 50`
    )
    .bind(gameId, buyerId)
    .all<ReceiptRow>();
  return (res.results ?? []).map(mapReceipt);
}

export async function acknowledgeDevProductReceipt(
  db: D1Database,
  receiptId: string,
  buyerId: string
): Promise<{ receiptId: string; deliveryStatus: 'granted'; alreadyGranted: boolean } | null> {
  const row = await db
    .prepare('SELECT id, buyer_id, delivery_status FROM game_product_purchases WHERE id = ? LIMIT 1')
    .bind(receiptId)
    .first<{ id: string; buyer_id: string; delivery_status?: string | null }>();
  if (!row || row.buyer_id !== buyerId) return null;
  if (row.delivery_status === 'granted') {
    return { receiptId, deliveryStatus: 'granted', alreadyGranted: true };
  }
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE game_product_purchases SET delivery_status = 'granted', delivered_at = ?
        WHERE id = ? AND buyer_id = ? AND delivery_status = 'pending'`
    )
    .bind(now, receiptId, buyerId)
    .run();
  return { receiptId, deliveryStatus: 'granted', alreadyGranted: false };
}
