// D1 persistence for named DataStores: global key/value entries scoped by
// (game, store, scope, key) plus automatic version history (last N writes).

import { isSafeDataKey } from './playerDataDb';

export const DATASTORE_VALUE_LIMIT_BYTES = 256 * 1024;
export const DATASTORE_VERSION_LIMIT = 8;
export const DATASTORE_PRELOAD_ENTRY_LIMIT = 2000;
export const DATASTORE_PRELOAD_VERSION_LIMIT = 4000;
export const DATASTORE_ORDERED_PRELOAD_LIMIT = 2000;

export interface DataStoreEntry {
  storeName: string;
  scope: string;
  key: string;
  value: unknown;
  version: number;
  updatedAt: string;
}

export interface DataStoreVersion {
  version: number;
  value: unknown;
  deleted: boolean;
  createdAt: string;
}

export interface DataStoreSnapshot {
  entries: DataStoreEntry[];
  versions: Array<DataStoreVersion & { storeName: string; scope: string; key: string }>;
}

const PART_RULE = 'use 1-64 letters, digits, _ . : -';

export function validateDataStoreName(value: unknown, label = 'DataStore name'): string {
  const clean = String(value ?? '').trim();
  if (!isSafeDataKey(clean)) throw new Error(`Invalid ${label}: ${PART_RULE}`);
  return clean;
}

export function validateDataStoreScope(value: unknown): string {
  const clean = value === undefined || value === null ? '' : String(value).trim();
  if (clean && !isSafeDataKey(clean)) throw new Error(`Invalid DataStore scope: ${PART_RULE}`);
  return clean;
}

export function serializeDataStoreValue(value: unknown): string {
  let json: string | undefined;
  try {
    json = JSON.stringify(value ?? null);
  } catch {
    throw new Error('DataStore value is not JSON-serializable');
  }
  if (json === undefined) throw new Error('DataStore value is not JSON-serializable');
  if (json.length > DATASTORE_VALUE_LIMIT_BYTES) {
    throw new Error(`DataStore value exceeds ${Math.floor(DATASTORE_VALUE_LIMIT_BYTES / 1024)} KB limit`);
  }
  return json;
}

export function parseDataStoreValue(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function entryId(gameId: string, storeName: string, scope: string, key: string): string {
  return `${gameId}|${storeName}|${scope}|${key}`;
}

function pruneVersionsStatement(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  key: string
): D1PreparedStatement {
  return db
    .prepare(
      `DELETE FROM datastore_versions
        WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?
          AND version <= (
            SELECT version FROM datastore_versions
             WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?
             ORDER BY version DESC LIMIT 1 OFFSET ?
          )`
    )
    .bind(
      gameId, storeName, scope, key,
      gameId, storeName, scope, key,
      DATASTORE_VERSION_LIMIT
    );
}

export async function loadDataStoreSnapshot(
  db: D1Database | undefined,
  gameId: string
): Promise<DataStoreSnapshot> {
  if (!db || !gameId) return { entries: [], versions: [] };
  const entriesRes = await db
    .prepare(
      `SELECT store_name, scope, entry_key, value_json, version, updated_at
         FROM datastore_entries
        WHERE game_id = ?
        ORDER BY updated_at DESC
        LIMIT ?`
    )
    .bind(gameId, DATASTORE_PRELOAD_ENTRY_LIMIT)
    .all<{
      store_name: string;
      scope: string;
      entry_key: string;
      value_json: string;
      version: number;
      updated_at: string;
    }>();
  const versionsRes = await db
    .prepare(
      `SELECT store_name, scope, entry_key, version, value_json, deleted, created_at
         FROM datastore_versions
        WHERE game_id = ?
        ORDER BY created_at DESC, version DESC
        LIMIT ?`
    )
    .bind(gameId, DATASTORE_PRELOAD_VERSION_LIMIT)
    .all<{
      store_name: string;
      scope: string;
      entry_key: string;
      version: number;
      value_json: string;
      deleted: number;
      created_at: string;
    }>();

  return {
    entries: (entriesRes.results ?? []).map((row) => ({
      storeName: row.store_name,
      scope: row.scope ?? '',
      key: row.entry_key,
      value: parseDataStoreValue(row.value_json),
      version: Number(row.version),
      updatedAt: row.updated_at
    })),
    versions: (versionsRes.results ?? []).map((row) => ({
      storeName: row.store_name,
      scope: row.scope ?? '',
      key: row.entry_key,
      version: Number(row.version),
      value: row.deleted ? null : parseDataStoreValue(row.value_json),
      deleted: Boolean(row.deleted),
      createdAt: row.created_at
    }))
  };
}

/** Inserts or updates one entry and records the new version atomically. */
export async function upsertDataStoreEntry(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  key: string,
  value: unknown
): Promise<void> {
  const json = serializeDataStoreValue(value);
  const now = new Date().toISOString();
  const id = entryId(gameId, storeName, scope, key);
  const tuple = [gameId, storeName, scope, key];
  await db.batch([
    db
      .prepare(
        `INSERT INTO datastore_entries (id, game_id, store_name, scope, entry_key, value_json, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(game_id, store_name, scope, entry_key) DO UPDATE SET
           value_json = excluded.value_json,
           version = datastore_entries.version + 1,
           updated_at = excluded.updated_at`
      )
      .bind(id, ...tuple, json, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO datastore_versions (id, game_id, store_name, scope, entry_key, version, value_json, deleted, created_at)
         SELECT ? || ':' || version, game_id, store_name, scope, entry_key, version, value_json, 0, ?
           FROM datastore_entries
          WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?`
      )
      .bind(id, now, ...tuple),
    pruneVersionsStatement(db, gameId, storeName, scope, key)
  ]);
}

/** Removes one entry and keeps a deleted tombstone in the version history. */
export async function deleteDataStoreEntry(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  key: string
): Promise<boolean> {
  const existing = await db
    .prepare(
      `SELECT version FROM datastore_entries
        WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?
        LIMIT 1`
    )
    .bind(gameId, storeName, scope, key)
    .first<{ version: number }>();
  if (!existing) return false;

  const nextVersion = Number(existing.version) + 1;
  const now = new Date().toISOString();
  const id = entryId(gameId, storeName, scope, key);
  await db.batch([
    db
      .prepare(
        `DELETE FROM datastore_entries
          WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?`
      )
      .bind(gameId, storeName, scope, key),
    db
      .prepare(
        `INSERT OR REPLACE INTO datastore_versions (id, game_id, store_name, scope, entry_key, version, value_json, deleted, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'null', 1, ?)`
      )
      .bind(`${id}:${nextVersion}`, gameId, storeName, scope, key, nextVersion, now),
    pruneVersionsStatement(db, gameId, storeName, scope, key)
  ]);
  return true;
}
