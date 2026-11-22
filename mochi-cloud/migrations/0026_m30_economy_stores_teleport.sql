-- Migration 0026: M30 Creator Economy (GamePasses & DevProducts),
-- Global OrderedDataStore, Cross-Shard MessagingService & Private Servers.

CREATE TABLE IF NOT EXISTS game_products (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  product_type TEXT NOT NULL CHECK(product_type IN ('gamepass', 'devproduct')),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price_coins INTEGER NOT NULL CHECK(price_coins >= 1),
  icon TEXT DEFAULT 'sparkles',
  active INTEGER NOT NULL DEFAULT 1,
  sales_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_products_game ON game_products(game_id, active, product_type);
CREATE INDEX IF NOT EXISTS idx_game_products_creator ON game_products(creator_id);

CREATE TABLE IF NOT EXISTS game_product_purchases (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  product_type TEXT NOT NULL CHECK(product_type IN ('gamepass', 'devproduct')),
  price_coins INTEGER NOT NULL,
  creator_payout INTEGER NOT NULL,
  platform_fee INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_purchases_buyer ON game_product_purchases(buyer_id, game_id, product_id);
CREATE INDEX IF NOT EXISTS idx_game_purchases_creator ON game_product_purchases(creator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ordered_datastore_entries (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  entry_key TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(game_id, store_name, entry_key)
);

CREATE INDEX IF NOT EXISTS idx_ordered_ds_desc ON ordered_datastore_entries(game_id, store_name, score DESC);
CREATE INDEX IF NOT EXISTS idx_ordered_ds_asc ON ordered_datastore_entries(game_id, store_name, score ASC);

CREATE TABLE IF NOT EXISTS cross_shard_messages (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  sender_shard TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cross_shard_topic ON cross_shard_messages(game_id, topic, created_at DESC);

CREATE TABLE IF NOT EXISTS private_servers (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  access_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT 'Private Server',
  max_players INTEGER NOT NULL DEFAULT 12,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_private_servers_game ON private_servers(game_id, owner_id, active);
CREATE INDEX IF NOT EXISTS idx_private_servers_code ON private_servers(access_code, active);
