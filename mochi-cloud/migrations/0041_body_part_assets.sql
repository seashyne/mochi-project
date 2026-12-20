-- Migration 0041: per-part avatar assets.
-- A user can replace each of the six R6 body parts independently. Ids point
-- at the existing avatar_assets registry; the JSON map keeps this additive
-- without six more columns and defaults to an empty map for old rows.

ALTER TABLE user_avatars ADD COLUMN part_ids TEXT NOT NULL DEFAULT '{}';
