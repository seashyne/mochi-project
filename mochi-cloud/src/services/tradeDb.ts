// Trade transaction helpers split cleanly to keep files compact and under line caps

import type { TradeOfferRecord } from './socialDb';

export async function createTradeOffer(
  db: D1Database,
  senderId: string,
  senderName: string,
  recipientId: string,
  recipientName: string,
  itemId: string,
  note: string
): Promise<TradeOfferRecord> {
  const owned = await db
    .prepare(
      `SELECT i.item_id, s.name, s.slot
         FROM inventory i
         JOIN shop_items s ON s.id = i.item_id
        WHERE i.user_id = ? AND i.item_id = ?
        LIMIT 1`
    )
    .bind(senderId, itemId)
    .first<{ item_id: string; name: string; slot: string }>();

  if (!owned) {
    throw new Error('Item not found in your inventory');
  }

  const recipientHas = await db
    .prepare(`SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ? LIMIT 1`)
    .bind(recipientId, itemId)
    .first();
  if (recipientHas) {
    throw new Error('Recipient already owns this item');
  }

  const id = `trade_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO trade_offers (id, sender_id, recipient_id, item_id, item_name, note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`
    )
    .bind(id, senderId, recipientId, owned.item_id, owned.name, note.trim() || null, now, now)
    .run();

  return {
    id,
    itemId: owned.item_id,
    itemName: owned.name,
    slot: owned.slot,
    senderId,
    senderName,
    recipientId,
    recipientName,
    note: note.trim(),
    status: 'open',
    isIncoming: false,
    at: now
  };
}

export async function acceptTradeOffer(
  db: D1Database,
  offerId: string,
  recipientId: string
): Promise<{ status: 'completed' }> {
  const offer = await db
    .prepare(`SELECT id, sender_id, recipient_id, item_id, status FROM trade_offers WHERE id = ? LIMIT 1`)
    .bind(offerId)
    .first<{ id: string; sender_id: string; recipient_id: string; item_id: string; status: string }>();

  if (!offer) throw new Error('Trade offer not found');
  if (offer.recipient_id !== recipientId) throw new Error('Only the recipient can accept this offer');
  if (offer.status !== 'open') throw new Error('Trade offer is no longer pending');

  const senderStillOwns = await db
    .prepare(`SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ? LIMIT 1`)
    .bind(offer.sender_id, offer.item_id)
    .first();
  if (!senderStillOwns) throw new Error('Sender no longer owns this item');

  const now = new Date().toISOString();
  await db.batch([
    db.prepare(`DELETE FROM inventory WHERE user_id = ? AND item_id = ?`).bind(offer.sender_id, offer.item_id),
    db
      .prepare(
        `INSERT OR IGNORE INTO inventory (user_id, item_id, acquired_at, price_paid)
         VALUES (?, ?, ?, 0)`
      )
      .bind(offer.recipient_id, offer.item_id, now),
    db.prepare(`UPDATE trade_offers SET status = 'completed', updated_at = ? WHERE id = ?`).bind(now, offer.id)
  ]);

  return { status: 'completed' };
}

export async function cancelTradeOffer(db: D1Database, offerId: string, actorUserId: string): Promise<void> {
  const offer = await db
    .prepare(`SELECT id, sender_id, recipient_id, status FROM trade_offers WHERE id = ? LIMIT 1`)
    .bind(offerId)
    .first<{ id: string; sender_id: string; recipient_id: string; status: string }>();

  if (!offer) throw new Error('Trade offer not found');
  if (offer.sender_id !== actorUserId && offer.recipient_id !== actorUserId) {
    throw new Error('Forbidden');
  }
  if (offer.status !== 'open') throw new Error('Trade offer is no longer pending');

  await db
    .prepare(`UPDATE trade_offers SET status = 'cancelled', updated_at = ? WHERE id = ?`)
    .bind(new Date().toISOString(), offer.id)
    .run();
}
