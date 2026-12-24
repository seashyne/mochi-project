-- Migration 0035: Remove the seeded demo games (migrations 0006 and 0009) from the catalog.
-- The platform lists only games that real creators created and published.
--
-- A seeded game is removed only while it still points at the version that
-- migration 0006 inserted. If someone published a newer version under one of
-- these ids, that game is a real one: it is kept and none of its rows are touched.
--
-- Ledgers and records are intentionally kept: game_product_purchases,
-- telemetry_events, player_reports and audit_logs.

DELETE FROM player_data
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM room_parties
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM user_presence
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM cross_shard_messages
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM private_servers
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM game_products
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

DELETE FROM ordered_datastore_entries
WHERE game_id IN (
  SELECT id FROM games
  WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
    AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1')
);

-- game_versions, game_sessions, game_votes and game_favorites cascade from games.
-- studio_project_drafts.game_id is set to NULL by its foreign key.
DELETE FROM games
WHERE id IN ('game_obby_01', 'game_tycoon_02', 'game_arena_03')
  AND current_version_id IN ('ver_obby_01_v1', 'ver_tycoon_02_v1', 'ver_arena_03_v1');
