-- Migration 0039: appearance identity for server-authoritative manifests.
-- rig_id selects the visual rig without changing the physics collider.
-- appearance_version is bumped by PUT /api/v1/avatars/me so clients and peers
-- can invalidate cached appearance data without polling the whole avatar.

ALTER TABLE user_avatars ADD COLUMN rig_id TEXT NOT NULL DEFAULT 'r6';
ALTER TABLE user_avatars ADD COLUMN appearance_version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_user_avatars_appearance ON user_avatars(user_id, appearance_version);
