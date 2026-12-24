-- Migration 0047: extra accessory attach points.
-- wrist mounts one accessory instance on each arm; waist mounts one on the
-- torso. Both use the existing primitive/GLB registry path and rig pivots.
ALTER TABLE user_avatars ADD COLUMN wrist_id TEXT;
ALTER TABLE user_avatars ADD COLUMN waist_id TEXT;
