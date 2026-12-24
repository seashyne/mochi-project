-- Migration 0037: Remove the seeded avatar accessory catalog (migrations 0012 and 0027).
-- The shop lists only items that real creators published through the UGC flow.
--
-- A row is removed only while it still looks exactly like the seed: owned by the
-- seed creator with the original seeded created_at. A creator who republished or
-- re-registered one of these ids at a later timestamp keeps their item.
--
-- Theme presets (migration 0021) are first-party platform capability: they map
-- 1:1 onto theme-presets.css and THEME_PRESETS, so they are deliberately kept.
-- The curated AVATAR_CATALOG is also kept: it defines how the 3D rig renders
-- each accessory style and validates equipped ids, so existing avatars keep
-- working after their shop_items row disappears.
--
-- coin_ledger stays intact as an immutable audit record, and no user_avatars
-- row is rewritten. inventory and trade_offers also cascade from shop_items;
-- the explicit deletes below keep the same behaviour on engines that run
-- migrations with foreign key enforcement turned off.

DELETE FROM inventory
WHERE item_id IN (
  SELECT id FROM shop_items
  WHERE slot <> 'theme'
    AND creator_id = 'usr_admin_master_001'
    AND created_at IN ('2026-11-10T00:00:00.000Z', '2026-11-22T00:00:00Z')
);

DELETE FROM trade_offers
WHERE item_id IN (
  SELECT id FROM shop_items
  WHERE slot <> 'theme'
    AND creator_id = 'usr_admin_master_001'
    AND created_at IN ('2026-11-10T00:00:00.000Z', '2026-11-22T00:00:00Z')
);

DELETE FROM shop_items
WHERE id IN (
  -- Migration 0012: twelve starter accessories
  'hat_cyber_beanie', 'hat_cap_classic', 'hat_crown_royal', 'hat_halo_neon',
  'hat_horns_imp', 'hat_bucket_studio', 'shirt_tee_plain', 'shirt_space_cadet',
  'shirt_stripes_racer', 'shirt_hoodie_zip', 'shirt_vest_tech', 'shirt_jacket_denim',
  -- Migration 0027: nine 7-slot catalog / UGC samples
  'hair_spikes', 'hair_ponytail', 'face_shades', 'back_wings', 'back_pack',
  'pants_cargo', 'pants_stripe', 'emote_wave', 'emote_dance'
)
  AND slot <> 'theme'
  AND creator_id = 'usr_admin_master_001'
  AND created_at IN ('2026-11-10T00:00:00.000Z', '2026-11-22T00:00:00Z');
