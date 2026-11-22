-- Safety and bug reports submitted from the in-game menu
CREATE TABLE IF NOT EXISTS player_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  reporter_username TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_user_id TEXT,
  target_username TEXT,
  game_id TEXT,
  room_id TEXT,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_player_reports_reporter ON player_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_player_reports_game ON player_reports(game_id, created_at);
