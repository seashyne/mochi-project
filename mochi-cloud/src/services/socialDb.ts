// Cloud D1 persistence helpers for real user friendships, direct messages, and inventory trades

import { findUserByIdentifier } from './userDb';
import type { User } from '../types/api';

export interface FriendRecord {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl?: string | null;
  numericId: number;
  role: string;
  addedAt: string;
}

export interface DirectMessageRecord {
  id: string;
  authorId: string;
  author: string;
  body: string;
  at: string;
  self: boolean;
}

export interface MessageThreadSummary {
  id: string;
  peerId: string;
  name: string;
  username: string;
  numericId: number;
  unread: number;
  messages: DirectMessageRecord[];
}

export interface TradeOfferRecord {
  id: string;
  itemId: string;
  itemName: string;
  slot?: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  note: string;
  status: 'open' | 'completed' | 'cancelled';
  isIncoming: boolean;
  at: string;
}

export async function resolveSocialTarget(db: D1Database, rawIdentifier: string): Promise<User | null> {
  const clean = rawIdentifier.trim().replace(/^[@#]/, '');
  if (!clean) return null;
  return findUserByIdentifier(db, clean);
}

export async function listFriends(db: D1Database, userId: string): Promise<FriendRecord[]> {
  let rows: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url?: string | null;
    numeric_id: number;
    role: string;
    created_at: string;
  }[] = [];

  try {
    const res = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.avatar_url, u.numeric_id, u.role, f.created_at
           FROM friendships f
           JOIN users u ON u.id = f.friend_id
          WHERE f.user_id = ? AND u.is_banned = 0
          ORDER BY f.created_at DESC`
      )
      .bind(userId)
      .all<typeof rows[number]>();
    rows = res.results || [];
  } catch {
    const res = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.numeric_id, u.role, f.created_at
           FROM friendships f
           JOIN users u ON u.id = f.friend_id
          WHERE f.user_id = ? AND u.is_banned = 0
          ORDER BY f.created_at DESC`
      )
      .bind(userId)
      .all<typeof rows[number]>();
    rows = res.results || [];
  }

  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? null,
    numericId: row.numeric_id,
    role: row.role,
    addedAt: row.created_at
  }));
}

export async function addFriendship(db: D1Database, userId: string, friend: User): Promise<FriendRecord> {
  const now = new Date().toISOString();
  // Mutual friendship: both accounts immediately see each other and can Join/Follow each other
  await db
    .prepare(
      `INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at)
       VALUES (?, ?, ?)`
    )
    .bind(userId, friend.id, now)
    .run();
  await db
    .prepare(
      `INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at)
       VALUES (?, ?, ?)`
    )
    .bind(friend.id, userId, now)
    .run();

  return {
    id: friend.id,
    username: friend.username,
    displayName: friend.displayName,
    avatarUrl: friend.avatarUrl ?? null,
    numericId: friend.numericId,
    role: friend.role,
    addedAt: now
  };
}

export async function removeFriendship(db: D1Database, userId: string, friendId: string): Promise<void> {
  await db.prepare(`DELETE FROM friendships WHERE user_id = ? AND friend_id = ?`).bind(userId, friendId).run();
  await db.prepare(`DELETE FROM friendships WHERE user_id = ? AND friend_id = ?`).bind(friendId, userId).run();
}

export async function listMessageThreads(db: D1Database, userId: string): Promise<MessageThreadSummary[]> {
  const res = await db
    .prepare(
      `SELECT dm.id, dm.sender_id, dm.recipient_id, dm.body, dm.is_read, dm.created_at,
              su.username AS sender_username, su.display_name AS sender_display, su.numeric_id AS sender_numeric,
              ru.username AS recipient_username, ru.display_name AS recipient_display, ru.numeric_id AS recipient_numeric
         FROM direct_messages dm
         JOIN users su ON su.id = dm.sender_id
         JOIN users ru ON ru.id = dm.recipient_id
        WHERE dm.sender_id = ? OR dm.recipient_id = ?
        ORDER BY dm.created_at ASC
        LIMIT 250`
    )
    .bind(userId, userId)
    .all<{
      id: string; sender_id: string; recipient_id: string; body: string; is_read: number; created_at: string;
      sender_username: string; sender_display: string | null; sender_numeric: number;
      recipient_username: string; recipient_display: string | null; recipient_numeric: number;
    }>();

  const map = new Map<string, MessageThreadSummary>();
  for (const row of res.results || []) {
    const isSelf = row.sender_id === userId;
    const peerId = isSelf ? row.recipient_id : row.sender_id;
    const peerUsername = isSelf ? row.recipient_username : row.sender_username;
    const peerName = (isSelf ? row.recipient_display : row.sender_display) || peerUsername;
    const peerNumericId = isSelf ? row.recipient_numeric : row.sender_numeric;

    let thread = map.get(peerId);
    if (!thread) {
      thread = {
        id: peerId,
        peerId,
        name: peerName,
        username: peerUsername,
        numericId: peerNumericId,
        unread: 0,
        messages: []
      };
      map.set(peerId, thread);
    }

    if (!isSelf && row.is_read === 0) thread.unread += 1;
    thread.messages.push({
      id: row.id,
      authorId: row.sender_id,
      author: row.sender_display || row.sender_username,
      body: row.body,
      at: row.created_at,
      self: isSelf
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    const lastA = a.messages[a.messages.length - 1]?.at || '';
    const lastB = b.messages[b.messages.length - 1]?.at || '';
    return lastB.localeCompare(lastA);
  });
}

export async function sendDirectMessage(
  db: D1Database,
  senderId: string,
  senderName: string,
  recipientId: string,
  body: string
): Promise<DirectMessageRecord> {
  const id = `dm_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO direct_messages (id, sender_id, recipient_id, body, is_read, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    )
    .bind(id, senderId, recipientId, body, now)
    .run();

  return { id, authorId: senderId, author: senderName, body, at: now, self: true };
}

export async function markMessagesRead(db: D1Database, userId: string, peerId: string): Promise<void> {
  await db
    .prepare(`UPDATE direct_messages SET is_read = 1 WHERE recipient_id = ? AND sender_id = ? AND is_read = 0`)
    .bind(userId, peerId)
    .run();
}

export async function listTradeOffers(db: D1Database, userId: string): Promise<TradeOfferRecord[]> {
  const res = await db
    .prepare(
      `SELECT t.id, t.sender_id, t.recipient_id, t.item_id, t.item_name, t.note, t.status, t.created_at,
              COALESCE(si.slot, '') AS item_slot,
              COALESCE(su.display_name, su.username) AS sender_name,
              COALESCE(ru.display_name, ru.username) AS recipient_name
         FROM trade_offers t
         JOIN users su ON su.id = t.sender_id
         JOIN users ru ON ru.id = t.recipient_id
         LEFT JOIN shop_items si ON si.id = t.item_id
        WHERE t.sender_id = ? OR t.recipient_id = ?
        ORDER BY t.created_at DESC
        LIMIT 100`
    )
    .bind(userId, userId)
    .all<{
      id: string; sender_id: string; recipient_id: string; item_id: string; item_name: string;
      note: string | null; status: string; created_at: string; item_slot: string;
      sender_name: string; recipient_name: string;
    }>();

  return (res.results || []).map((row) => ({
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name,
    slot: row.item_slot || undefined,
    senderId: row.sender_id,
    senderName: row.sender_name,
    recipientId: row.recipient_id,
    recipientName: row.recipient_name,
    note: row.note || '',
    status: (row.status as TradeOfferRecord['status']) || 'open',
    isIncoming: row.recipient_id === userId,
    at: row.created_at
  }));
}
