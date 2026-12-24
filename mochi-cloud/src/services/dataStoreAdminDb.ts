// Read-side queries for the creator DataStore REST API: browse stores, keys,
// values, and version history. Writes live in dataStoreDb.ts.

import { parseDataStoreValue } from './dataStoreDb';

export interface DataStoreEntryView {
  key: string;
  value: unknown;
  version: number;
  updatedAt: string;
}

export interface DataStoreStoreSummary {
  storeName: string;
  scope: string;
  entries: number;
  updatedAt: string;
}

export interface DataStoreVersionView {
  version: number;
  value: unknown;
  deleted: boolean;
  createdAt: string;
}

export async function getDataStoreEntry(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  key: string
): Promise<DataStoreEntryView | null> {
  const row = await db
    .prepare(
      `SELECT entry_key, value_json, version, updated_at
         FROM datastore_entries
        WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?
        LIMIT 1`
    )
    .bind(gameId, storeName, scope, key)
    .first<{ entry_key: string; value_json: string; version: number; updated_at: string }>();
  if (!row) return null;
  return {
    key: row.entry_key,
    value: parseDataStoreValue(row.value_json),
    version: Number(row.version),
    updatedAt: row.updated_at
  };
}

export async function listDataStoreEntries(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  prefix: string,
  limit: number
): Promise<DataStoreEntryView[]> {
  const conditions = ['game_id = ?', 'store_name = ?', 'scope = ?'];
  const bindings: unknown[] = [gameId, storeName, scope];
  if (prefix) {
    const escaped = prefix.replace(/[\\%_]/g, (char) => `\\${char}`);
    conditions.push("entry_key LIKE ? ESCAPE '\\'");
    bindings.push(`${escaped}%`);
  }
  bindings.push(limit);

  const res = await db
    .prepare(
      `SELECT entry_key, value_json, version, updated_at
         FROM datastore_entries
        WHERE ${conditions.join(' AND ')}
        ORDER BY entry_key ASC
        LIMIT ?`
    )
    .bind(...bindings)
    .all<{ entry_key: string; value_json: string; version: number; updated_at: string }>();

  return (res.results ?? []).map((row) => ({
    key: row.entry_key,
    value: parseDataStoreValue(row.value_json),
    version: Number(row.version),
    updatedAt: row.updated_at
  }));
}

export async function listDataStoreStores(
  db: D1Database,
  gameId: string
): Promise<DataStoreStoreSummary[]> {
  const res = await db
    .prepare(
      `SELECT store_name, scope, COUNT(*) AS entries, MAX(updated_at) AS updated_at
         FROM datastore_entries
        WHERE game_id = ?
        GROUP BY store_name, scope
        ORDER BY store_name ASC, scope ASC`
    )
    .bind(gameId)
    .all<{ store_name: string; scope: string; entries: number; updated_at: string }>();

  return (res.results ?? []).map((row) => ({
    storeName: row.store_name,
    scope: row.scope ?? '',
    entries: Number(row.entries),
    updatedAt: row.updated_at
  }));
}

export async function listDataStoreVersions(
  db: D1Database,
  gameId: string,
  storeName: string,
  scope: string,
  key: string,
  limit: number
): Promise<DataStoreVersionView[]> {
  const res = await db
    .prepare(
      `SELECT version, value_json, deleted, created_at
         FROM datastore_versions
        WHERE game_id = ? AND store_name = ? AND scope = ? AND entry_key = ?
        ORDER BY version DESC
        LIMIT ?`
    )
    .bind(gameId, storeName, scope, key, limit)
    .all<{ version: number; value_json: string; deleted: number; created_at: string }>();

  return (res.results ?? []).map((row) => ({
    version: Number(row.version),
    value: row.deleted ? null : parseDataStoreValue(row.value_json),
    deleted: Boolean(row.deleted),
    createdAt: row.created_at
  }));
}
