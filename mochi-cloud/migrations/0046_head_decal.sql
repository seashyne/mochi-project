-- Migration 0046: face/head decal layer.
-- A painted texture on the head's six faces, above the full-body skin and below
-- accessories; null means no decal is equipped.
ALTER TABLE user_avatars ADD COLUMN head_decal_id TEXT;
