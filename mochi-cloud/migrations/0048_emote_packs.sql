-- Migration 0048: animation packs with pack-level ownership.
-- A pack groups emote ids behind one shop item; owning the item grants access
-- to every emote in the pack, without owning each emote separately.
CREATE TABLE IF NOT EXISTS emote_packs (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT,
  emote_ids TEXT NOT NULL DEFAULT '[]',
  price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_emote_packs_status ON emote_packs(status, created_at);
ALTER TABLE user_avatars ADD COLUMN emote_pack_id TEXT;
