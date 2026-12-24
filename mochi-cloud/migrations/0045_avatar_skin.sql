-- Migration 0045: full-body skin layer.
-- One painted texture covers all six R6 parts; it sits below the part colours
-- and below the shirt/pants garment layers. Null means no skin is equipped.
ALTER TABLE user_avatars ADD COLUMN skin_id TEXT;
