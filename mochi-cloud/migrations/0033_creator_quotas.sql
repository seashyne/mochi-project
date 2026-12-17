-- Migration 0033: M-C creator quotas.
-- One row per creator: the storage ceiling and the daily upload count, with
-- the usage columns updated by the upload pipeline so the gate is one read.

CREATE TABLE IF NOT EXISTS creator_quotas (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  storage_bytes_limit INTEGER NOT NULL DEFAULT 1073741824,
  uploads_per_day INTEGER NOT NULL DEFAULT 500,
  storage_bytes_used INTEGER NOT NULL DEFAULT 0,
  uploads_today INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_creator_quotas_day ON creator_quotas(day);

-- Seed from what each creator already has registered.
INSERT OR IGNORE INTO creator_quotas (user_id, storage_bytes_limit, uploads_per_day, storage_bytes_used, uploads_today, day, updated_at)
SELECT
  f.owner_id,
  1073741824,
  500,
  COALESCE(SUM(f.size_bytes), 0),
  0,
  date('now'),
  datetime('now')
FROM asset_files f
GROUP BY f.owner_id;
