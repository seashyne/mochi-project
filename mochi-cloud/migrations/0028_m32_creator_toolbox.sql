-- Migration 0028: M32 Public Creator Toolbox Marketplace

CREATE TABLE IF NOT EXISTS toolbox_items (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL DEFAULT 'MochiCreator',
  kind TEXT NOT NULL CHECK(kind IN ('model', 'script', 'material', 'ui')),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  payload_json TEXT NOT NULL,
  uses_count INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 1,
  has_unsafe_patterns INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_toolbox_kind_uses ON toolbox_items(kind, uses_count DESC);

INSERT OR IGNORE INTO toolbox_items (id, creator_id, creator_name, kind, name, description, payload_json, uses_count, verified, has_unsafe_patterns, created_at) VALUES
  ('tb_speed_pad', 'usr_admin_master_001', 'MochiOfficial', 'model', 'Neon Speed Booster', 'Jump & sprint pad preset.', '{"type":"jump_pad","name":"SpeedBooster","color":"#00a2ff","size":{"x":4,"y":0.5,"z":4}}', 142, 1, 0, '2026-11-22T00:00:00Z'),
  ('tb_coin_ring', 'usr_admin_master_001', 'MochiOfficial', 'model', 'Golden Stage Coin', 'Collectible coin scoring +10.', '{"type":"coin","name":"StageCoin","color":"#fbbf24","size":{"x":1.5,"y":1.5,"z":1.5}}', 98, 1, 0, '2026-11-22T00:00:00Z'),
  ('tb_leader_hud', 'usr_admin_master_001', 'MochiOfficial', 'ui', 'Clean Coin Counter UI', 'ScreenGui corner badge script.', '{"luaScript":"ui.setHud(\\"coins\\", { title = \\"Coins\\", value = 0 })"}', 74, 1, 0, '2026-11-22T00:00:00Z'),
  ('tb_vehicle_buggy', 'usr_admin_master_001', 'MochiOfficial', 'model', 'Starter Race Seat', 'Drivable vehicle seat block.', '{"type":"vehicle_seat","name":"RaceSeat","color":"#38bdf8","size":{"x":2,"y":1,"z":3}}', 61, 1, 0, '2026-11-22T00:00:00Z');
