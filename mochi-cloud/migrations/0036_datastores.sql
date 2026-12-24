-- Migration 0036: Named DataStores (global key/value with scopes and automatic
-- version history) backing DataStoreService:GetDataStore(name, scope).

CREATE TABLE IF NOT EXISTS datastore_entries (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '',
  entry_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(game_id, store_name, scope, entry_key)
);

CREATE INDEX IF NOT EXISTS idx_datastore_entries_scope
  ON datastore_entries(game_id, store_name, scope, entry_key);

CREATE TABLE IF NOT EXISTS datastore_versions (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '',
  entry_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  value_json TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(game_id, store_name, scope, entry_key, version)
);

CREATE INDEX IF NOT EXISTS idx_datastore_versions_key
  ON datastore_versions(game_id, store_name, scope, entry_key, version DESC);
