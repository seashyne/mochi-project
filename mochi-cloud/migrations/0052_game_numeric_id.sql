-- Add sequential memorable numeric Place/Game IDs (100001, 100002, ...) alongside existing game records.
ALTER TABLE games ADD COLUMN numeric_id INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS idx_games_numeric_id ON games(numeric_id);
