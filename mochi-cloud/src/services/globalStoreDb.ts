// D1 persistence for M30 global OrderedDataStore (cross-shard leaderboards)
// and MessagingService (cross-shard topic pub/sub with short TTL).

import { isSafeDataKey } from './playerDataDb';

export interface OrderedDataEntry {
  key: string;
  value: number;
  updatedAt: string;
}

export interface CrossShardMessage {
  id: string;
  gameId: string;
  topic: string;
  payload: unknown;
  senderShard: string;
  createdAt: string;
}

const MAX_PAGE_SIZE = 100;
const MESSAGE_TTL_MS = 15 * 60_000;

function validateStoreName(name: string): string {
  const clean = name.trim();
  if (!isSafeDataKey(clean)) throw new Error('Invalid store or topic name');
  return clean;
}

export async function setOrderedStoreScore(
  db: D1Database,
  gameId: string,
  storeName: string,
  entryKey: string,
  score: number
): Promise<OrderedDataEntry> {
  const store = validateStoreName(storeName);
  const key = validateStoreName(entryKey);
  const numeric = Math.trunc(Number(score));
  if (!Number.isFinite(numeric)) throw new Error('OrderedDataStore score must be finite integer');

  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO ordered_datastore_entries (id, game_id, store_name, entry_key, score, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(game_id, store_name, entry_key) DO UPDATE SET
         score = excluded.score,
         updated_at = excluded.updated_at`
    )
    .bind(`${gameId}:${store}:${key}`, gameId, store, key, numeric, now)
    .run();

  return { key, value: numeric, updatedAt: now };
}

export async function incrementOrderedStoreScore(
  db: D1Database,
  gameId: string,
  storeName: string,
  entryKey: string,
  delta: number
): Promise<OrderedDataEntry> {
  const store = validateStoreName(storeName);
  const key = validateStoreName(entryKey);
  const step = Math.trunc(Number(delta));
  if (!Number.isFinite(step)) throw new Error('Increment delta must be finite');

  const existing = await db
    .prepare(
      `SELECT score FROM ordered_datastore_entries
        WHERE game_id = ? AND store_name = ? AND entry_key = ? LIMIT 1`
    )
    .bind(gameId, store, key)
    .first<{ score: number }>();

  const next = Number(existing?.score ?? 0) + step;
  return setOrderedStoreScore(db, gameId, store, key, next);
}

export async function getOrderedStoreSorted(
  db: D1Database,
  gameId: string,
  storeName: string,
  opts: { ascending?: boolean; pageSize?: number; minValue?: number; maxValue?: number } = {}
): Promise<OrderedDataEntry[]> {
  const store = validateStoreName(storeName);
  const limit = Math.max(1, Math.min(MAX_PAGE_SIZE, Math.trunc(opts.pageSize ?? 25)));
  const dir = opts.ascending ? 'ASC' : 'DESC';

  const conditions = ['game_id = ?', 'store_name = ?'];
  const bindings: unknown[] = [gameId, store];
  if (typeof opts.minValue === 'number' && Number.isFinite(opts.minValue)) {
    conditions.push('score >= ?');
    bindings.push(Math.trunc(opts.minValue));
  }
  if (typeof opts.maxValue === 'number' && Number.isFinite(opts.maxValue)) {
    conditions.push('score <= ?');
    bindings.push(Math.trunc(opts.maxValue));
  }
  bindings.push(limit);

  const res = await db
    .prepare(
      `SELECT entry_key, score, updated_at
         FROM ordered_datastore_entries
        WHERE ${conditions.join(' AND ')}
        ORDER BY score ${dir}, updated_at ASC
        LIMIT ?`
    )
    .bind(...bindings)
    .all<{ entry_key: string; score: number; updated_at: string }>();

  return (res.results ?? []).map((r) => ({
    key: r.entry_key,
    value: Number(r.score),
    updatedAt: r.updated_at
  }));
}

export async function getOrderedStoreScore(
  db: D1Database,
  gameId: string,
  storeName: string,
  entryKey: string
): Promise<number | null> {
  const store = validateStoreName(storeName);
  const key = validateStoreName(entryKey);
  const row = await db
    .prepare(
      `SELECT score FROM ordered_datastore_entries
        WHERE game_id = ? AND store_name = ? AND entry_key = ? LIMIT 1`
    )
    .bind(gameId, store, key)
    .first<{ score: number }>();
  return row ? Number(row.score) : null;
}

export async function removeOrderedStoreScore(
  db: D1Database,
  gameId: string,
  storeName: string,
  entryKey: string
): Promise<boolean> {
  const store = validateStoreName(storeName);
  const key = validateStoreName(entryKey);
  const result = await db
    .prepare(
      `DELETE FROM ordered_datastore_entries
        WHERE game_id = ? AND store_name = ? AND entry_key = ?`
    )
    .bind(gameId, store, key)
    .run();
  return Number(result?.meta?.changes ?? 0) > 0;
}

export async function loadOrderedStoreSnapshot(
  db: D1Database | undefined,
  gameId: string,
  limit = 2000
): Promise<Array<{ storeName: string; key: string; score: number }>> {
  if (!db || !gameId) return [];
  const res = await db
    .prepare(
      `SELECT store_name, entry_key, score
         FROM ordered_datastore_entries
        WHERE game_id = ?
        ORDER BY score DESC, updated_at ASC
        LIMIT ?`
    )
    .bind(gameId, limit)
    .all<{ store_name: string; entry_key: string; score: number }>();
  return (res.results ?? []).map((row) => ({
    storeName: row.store_name,
    key: row.entry_key,
    score: Number(row.score)
  }));
}

export async function publishCrossShardMessage(
  db: D1Database,
  gameId: string,
  topic: string,
  payload: unknown,
  senderShard = ''
): Promise<CrossShardMessage> {
  const cleanTopic = validateStoreName(topic);
  const id = `msg_${crypto.randomUUID().slice(0, 14)}`;
  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + MESSAGE_TTL_MS).toISOString();
  const payloadJson = JSON.stringify(payload ?? null);

  await db
    .prepare(
      `INSERT INTO cross_shard_messages (id, game_id, topic, payload_json, sender_shard, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, gameId, cleanTopic, payloadJson, senderShard.slice(0, 48), createdAt, expiresAt)
    .run();

  return { id, gameId, topic: cleanTopic, payload: payload ?? null, senderShard, createdAt };
}

export async function pollCrossShardMessages(
  db: D1Database,
  gameId: string,
  topic: string,
  sinceIso?: string | null
): Promise<CrossShardMessage[]> {
  const cleanTopic = validateStoreName(topic);
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      sinceIso
        ? `SELECT id, game_id, topic, payload_json, sender_shard, created_at
             FROM cross_shard_messages
            WHERE game_id = ? AND topic = ? AND expires_at > ? AND created_at > ?
            ORDER BY created_at ASC LIMIT 50`
        : `SELECT id, game_id, topic, payload_json, sender_shard, created_at
             FROM cross_shard_messages
            WHERE game_id = ? AND topic = ? AND expires_at > ?
            ORDER BY created_at DESC LIMIT 25`
    )
    .bind(...(sinceIso ? [gameId, cleanTopic, now, sinceIso] : [gameId, cleanTopic, now]))
    .all<{ id: string; game_id: string; topic: string; payload_json: string; sender_shard: string; created_at: string }>();

  const rows = res.results ?? [];
  const ordered = sinceIso ? rows : [...rows].reverse();
  return ordered.map((r) => {
    let payload: unknown = null;
    try { payload = JSON.parse(r.payload_json); } catch { payload = null; }
    return {
      id: r.id,
      gameId: r.game_id,
      topic: r.topic,
      payload,
      senderShard: r.sender_shard || '',
      createdAt: r.created_at
    };
  });
}
