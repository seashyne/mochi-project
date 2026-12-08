-- Migration 0030: M39 User Profile Photos, Multi-Session Account Tracking, and Community Group Co-Creation

ALTER TABLE users ADD COLUMN avatar_url TEXT;

CREATE TABLE IF NOT EXISTS account_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_label TEXT NOT NULL DEFAULT 'Web Browser',
  surface TEXT NOT NULL DEFAULT 'player',
  ip_hint TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_sessions_user ON account_sessions(user_id, revoked, last_seen_at DESC);

ALTER TABLE studio_project_drafts ADD COLUMN group_id TEXT;
ALTER TABLE games ADD COLUMN group_id TEXT;

CREATE INDEX IF NOT EXISTS idx_drafts_group ON studio_project_drafts(group_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_group ON games(group_id, updated_at DESC);
