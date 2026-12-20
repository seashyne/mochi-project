-- Migration 0040: painted clothing in the wearable registry.
-- Creator-uploaded shirts and pants are PNG textures mapped through the Mochi
-- clothing template. SQLite cannot alter a CHECK constraint in place, so the
-- registry table is rebuilt with the new render type and its rows carried over.

CREATE TABLE IF NOT EXISTS avatar_assets_rebuilt (
  asset_id TEXT PRIMARY KEY,
  access_id TEXT REFERENCES asset_access_keys(access_id) ON DELETE SET NULL,
  slot TEXT NOT NULL,
  kind TEXT NOT NULL,
  display_name TEXT,
  render_type TEXT NOT NULL DEFAULT 'primitive'
    CHECK (render_type IN ('primitive', 'glb', 'texture')),
  primitive_style TEXT,
  color TEXT,
  bounds_json TEXT,
  audit_json TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'delisted', 'blocked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO avatar_assets_rebuilt SELECT * FROM avatar_assets;
DROP TABLE avatar_assets;
ALTER TABLE avatar_assets_rebuilt RENAME TO avatar_assets;

CREATE INDEX IF NOT EXISTS idx_avatar_assets_slot_status ON avatar_assets(slot, status);
CREATE INDEX IF NOT EXISTS idx_avatar_assets_access ON avatar_assets(access_id);
