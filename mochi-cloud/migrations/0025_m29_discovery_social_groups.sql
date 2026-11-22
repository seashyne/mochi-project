-- Migration 0025: M29 Game Ratings/Favorites, Live User Presence, D1 Groups, Announcements & Mochi Plus

CREATE TABLE IF NOT EXISTS game_votes (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  vote INTEGER NOT NULL CHECK(vote IN (1, -1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS game_favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS user_presence (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'online',
  game_id TEXT,
  room_shard INTEGER,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  tag TEXT NOT NULL DEFAULT 'PLATFORM',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcement_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, announcement_id)
);

CREATE TABLE IF NOT EXISTS mochi_plus_memberships (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'plus',
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_votes_game ON game_votes(game_id);
CREATE INDEX IF NOT EXISTS idx_game_favorites_user ON game_favorites(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_presence_updated ON user_presence(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);

INSERT OR IGNORE INTO announcements (id, tag, title, body, published_at, created_at) VALUES
  ('news_2026_11_10_ui', 'PLATFORM', 'Platform UX & Dark Theme Upgrade', 'Home, Inventory, Friends, Messages, and Settings now run live on Cloudflare D1 with comfortable Obsidian & Quartz themes.', '2026-11-10', '2026-11-10T00:00:00.000Z'),
  ('news_2026_11_08_studio', 'STUDIO', 'Mochi Studio: Full 3D Editing & Lua 5.4 Sandbox', 'Build 3D worlds with terrain sculpt, constraints, Tool hotbars, VehicleSeats, and real-time Lua scripting before publishing.', '2026-11-08', '2026-11-08T00:00:00.000Z'),
  ('news_2026_11_07_shop', 'SHOP', 'Avatar Marketplace Now Open', 'Unlock hats, shirts, and UI themes with Mochi Coins and equip them instantly on your 3D character.', '2026-11-07', '2026-11-07T00:00:00.000Z'),
  ('news_2026_11_01_multiplayer', 'COMMUNITY', 'Durable Objects Shards & 3D Spatial Voice', 'Play across real sharded multiplayer rooms with live Tab leaderstats and proximity WebRTC spatial voice chat.', '2026-11-01', '2026-11-01T00:00:00.000Z');
