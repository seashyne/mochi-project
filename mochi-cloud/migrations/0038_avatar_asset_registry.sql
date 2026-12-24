-- Migration 0038: wearable asset registry.
-- A stable asset_id (shop_items.id) points at an existing access id, which
-- points at a versioned file. Render descriptors stop living in TypeScript.
--
-- Curated primitives have no backing file: they are first-party platform
-- accessories rendered by style + color, so access_id is nullable and the
-- table deliberately has no FK to shop_items (migration 0037 removed the
-- seeded shop rows these ids used to have).

CREATE TABLE IF NOT EXISTS avatar_assets (
  asset_id TEXT PRIMARY KEY,
  access_id TEXT REFERENCES asset_access_keys(access_id) ON DELETE SET NULL,
  slot TEXT NOT NULL,
  kind TEXT NOT NULL,
  display_name TEXT,
  render_type TEXT NOT NULL DEFAULT 'primitive'
    CHECK (render_type IN ('primitive', 'glb')),
  primitive_style TEXT,
  color TEXT,
  bounds_json TEXT,
  audit_json TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'delisted', 'blocked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avatar_assets_slot_status ON avatar_assets(slot, status);
CREATE INDEX IF NOT EXISTS idx_avatar_assets_access ON avatar_assets(access_id);

-- Backfill the 28 curated accessories from AVATAR_CATALOG as registry data.
-- INSERT OR IGNORE keeps creator-registered rows if a database was seeded ahead.
INSERT OR IGNORE INTO avatar_assets
  (asset_id, slot, kind, display_name, render_type, primitive_style, color, status, created_at, updated_at)
VALUES
  ('hat_cyber_beanie', 'hat', 'hat', 'Cyber Beanie', 'primitive', 'beanie', '#00e5ff', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hat_cap_classic', 'hat', 'hat', 'Classic Cap', 'primitive', 'cap', '#ef4444', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hat_crown_royal', 'hat', 'hat', 'Royal Crown', 'primitive', 'crown', '#fbbf24', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hat_halo_neon', 'hat', 'hat', 'Neon Halo', 'primitive', 'halo', '#a3e635', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hat_horns_imp', 'hat', 'hat', 'Imp Horns', 'primitive', 'horns', '#f43f5e', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hat_bucket_studio', 'hat', 'hat', 'Studio Bucket', 'primitive', 'bucket', '#8b5cf6', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_space_cadet', 'shirt', 'shirt', 'Space Cadet', 'primitive', 'decal', '#e0e7ff', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_stripes_racer', 'shirt', 'shirt', 'Racer Stripes', 'primitive', 'stripes', '#f8fafc', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_hoodie_zip', 'shirt', 'shirt', 'Zip Hoodie', 'primitive', 'hoodie', '#334155', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_vest_tech', 'shirt', 'shirt', 'Tech Vest', 'primitive', 'vest', '#0ea5e9', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_tee_plain', 'shirt', 'shirt', 'Plain Tee', 'primitive', 'tee', '#facc15', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('shirt_jacket_denim', 'shirt', 'shirt', 'Denim Jacket', 'primitive', 'jacket', '#3b82f6', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hair_spikes', 'hair', 'hair', 'Neon Spikes', 'primitive', 'spikes', '#0ea5e9', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hair_afro', 'hair', 'hair', 'Classic Afro', 'primitive', 'afro', '#1f2937', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('hair_ponytail', 'hair', 'hair', 'Action Ponytail', 'primitive', 'ponytail', '#a855f7', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('face_visor', 'face', 'face', 'Cyber Visor', 'primitive', 'visor', '#38bdf8', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('face_shades', 'face', 'face', 'Pixel Shades', 'primitive', 'shades', '#0f172a', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('face_smile', 'face', 'face', 'Star Smile', 'primitive', 'smile', '#f43f5e', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('back_wings', 'back', 'back', 'Holo Wings', 'primitive', 'wings', '#22d3ee', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('back_pack', 'back', 'back', 'Jet Backpack', 'primitive', 'pack', '#f97316', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('back_katana', 'back', 'back', 'Twin Blades', 'primitive', 'katana', '#e2e8f0', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('pants_cargo', 'pants', 'pants', 'Tactical Cargo', 'primitive', 'cargo', '#334155', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('pants_stripe', 'pants', 'pants', 'Track Stripe', 'primitive', 'stripe', '#2563eb', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('pants_shorts', 'pants', 'pants', 'Builder Shorts', 'primitive', 'shorts', '#0f766e', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('emote_wave', 'emote', 'emote', 'Friendly Wave', 'primitive', 'wave', '#38bdf8', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('emote_dance', 'emote', 'emote', 'Victory Dance', 'primitive', 'dance', '#a855f7', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('emote_cheer', 'emote', 'emote', 'Jump Cheer', 'primitive', 'cheer', '#fbbf24', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z'),
  ('emote_spin', 'emote', 'emote', '360 Spin', 'primitive', 'spin', '#34d399', 'active', '2026-12-17T00:00:00.000Z', '2026-12-17T00:00:00.000Z');
