-- Migration 0027: M31 Full 7-Slot 3D Avatar Catalog Items & Creator UGC Metadata

ALTER TABLE shop_items ADD COLUMN ugc_meta_json TEXT;

INSERT OR IGNORE INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at) VALUES
  ('hair_spikes', 'usr_admin_master_001', 'hair', 'Neon Spikes', 'Stylized spiky hair for Mochi avatars.', 0, 'approved', 'hair_spikes', NULL, 12, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('hair_ponytail', 'usr_admin_master_001', 'hair', 'Action Ponytail', 'Sleek athletic ponytail.', 40, 'approved', 'hair_ponytail', NULL, 8, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('face_shades', 'usr_admin_master_001', 'face', 'Pixel Shades', 'Retro dark sunglasses.', 25, 'approved', 'face_shades', NULL, 15, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('back_wings', 'usr_admin_master_001', 'back', 'Holo Wings', 'Translucent cyber wings for your avatar back.', 120, 'approved', 'back_wings', NULL, 19, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('back_pack', 'usr_admin_master_001', 'back', 'Jet Backpack', 'Tactical adventure backpack.', 0, 'approved', 'back_pack', NULL, 11, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('pants_cargo', 'usr_admin_master_001', 'pants', 'Tactical Cargo', 'Padded utility cargo pants.', 0, 'approved', 'pants_cargo', NULL, 9, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('pants_stripe', 'usr_admin_master_001', 'pants', 'Track Stripe', 'Lightweight racing pants.', 35, 'approved', 'pants_stripe', NULL, 6, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('emote_wave', 'usr_admin_master_001', 'emote', 'Friendly Wave', 'Greet nearby players in 3D.', 0, 'approved', 'emote_wave', NULL, 24, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z'),
  ('emote_dance', 'usr_admin_master_001', 'emote', 'Victory Dance', 'Celebrate winning a stage.', 60, 'approved', 'emote_dance', NULL, 18, '2026-11-22T00:00:00Z', '2026-11-22T00:00:00Z');
