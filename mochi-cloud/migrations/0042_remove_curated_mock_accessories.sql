-- Migration 0042: Remove the curated mock accessories from the avatar registry.
-- Migration 0038 backfilled the 28 curated items from AVATAR_CATALOG as active
-- registry rows. The avatar moves to a real R6 + skin design where only assets
-- that creators registered may be equipped, so those seeded rows go away.
--
-- A row is removed only while it still looks exactly like the 0038 seed:
-- primitive render, no backing file, created at the seed timestamp, and one of
-- the curated ids. Anything a creator re-registered is left untouched.

-- 1. Clear equipped references to seeded ids on existing avatars.
UPDATE user_avatars
SET hat_id = NULL
WHERE hat_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

UPDATE user_avatars
SET shirt_id = NULL
WHERE shirt_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

UPDATE user_avatars
SET pants_id = NULL
WHERE pants_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

UPDATE user_avatars
SET face_id = NULL
WHERE face_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

UPDATE user_avatars
SET hair_id = NULL
WHERE hair_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

UPDATE user_avatars
SET back_id = NULL
WHERE back_id IN (
  SELECT asset_id FROM avatar_assets
  WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
);

-- 2. Strip seeded emote ids from equipped emote lists. json_valid keeps one
-- malformed row from aborting the migration.
UPDATE user_avatars
SET emote_ids = (
  SELECT COALESCE(json_group_array(value), '[]')
  FROM json_each(user_avatars.emote_ids)
  WHERE value NOT IN (
    SELECT asset_id FROM avatar_assets
    WHERE created_at = '2026-12-17T00:00:00.000Z' AND render_type = 'primitive' AND access_id IS NULL
  )
)
WHERE emote_ids IS NOT NULL
  AND emote_ids <> '[]'
  AND json_valid(emote_ids) = 1;

-- 3. Delete the seeded registry rows themselves.
DELETE FROM avatar_assets
WHERE created_at = '2026-12-17T00:00:00.000Z'
  AND render_type = 'primitive'
  AND access_id IS NULL
  AND asset_id IN (
    'hat_cyber_beanie', 'hat_cap_classic', 'hat_crown_royal', 'hat_halo_neon',
    'hat_horns_imp', 'hat_bucket_studio', 'shirt_space_cadet', 'shirt_stripes_racer',
    'shirt_hoodie_zip', 'shirt_vest_tech', 'shirt_tee_plain', 'shirt_jacket_denim',
    'hair_spikes', 'hair_afro', 'hair_ponytail', 'face_visor', 'face_shades',
    'face_smile', 'back_wings', 'back_pack', 'back_katana', 'pants_cargo',
    'pants_stripe', 'pants_shorts', 'emote_wave', 'emote_dance', 'emote_cheer',
    'emote_spin'
  );
