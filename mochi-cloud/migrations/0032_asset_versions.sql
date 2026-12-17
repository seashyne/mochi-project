-- Migration 0032: M-B asset versions + thumbnails.
-- A file id stays stable for its lifetime while its content moves forward:
-- every upload (initial or replacement) appends an immutable version row that
-- points at content-addressed bytes. Nothing rewrites existing rows.

CREATE TABLE IF NOT EXISTS asset_versions (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES asset_files(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  object_key TEXT NOT NULL,
  hash TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(file_id, version)
);

CREATE INDEX IF NOT EXISTS idx_asset_versions_file ON asset_versions(file_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_asset_versions_hash ON asset_versions(hash);

ALTER TABLE asset_files ADD COLUMN current_version_id TEXT REFERENCES asset_versions(id) ON DELETE SET NULL;

-- Upload-time scan verdict (M-C). 'clean' unblocks marketplace listing;
-- 'pending' awaits the scan; 'flagged' blocks public listing only.
ALTER TABLE asset_files ADD COLUMN scan_status TEXT NOT NULL DEFAULT 'pending'
  CHECK (scan_status IN ('pending', 'clean', 'flagged'));

-- Thumbnails are generated server-side (M-F) or client-updated (M-B fallback);
-- the registry owns the pointer, R2 owns the bytes.
CREATE TABLE IF NOT EXISTS asset_thumbnails (
  file_id TEXT PRIMARY KEY REFERENCES asset_files(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'preview',
  created_at TEXT NOT NULL
);

-- Backfill version 1 for every existing file from its own row.
INSERT INTO asset_versions (id, file_id, version, object_key, hash, size_bytes, content_type, note, created_at)
SELECT
  'ver_' || substr(f.id, 5) || '_1',
  f.id,
  1,
  f.object_key,
  f.hash,
  f.size_bytes,
  f.content_type,
  'backfill',
  f.created_at
FROM asset_files f
WHERE NOT EXISTS (SELECT 1 FROM asset_versions v WHERE v.file_id = f.id);

UPDATE asset_files
SET current_version_id = (
  SELECT id FROM asset_versions v WHERE v.file_id = asset_files.id ORDER BY version DESC LIMIT 1
)
WHERE current_version_id IS NULL;
