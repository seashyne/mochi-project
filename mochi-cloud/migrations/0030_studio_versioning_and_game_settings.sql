-- Migration 0030: Separate Studio Draft versioning & Game Experience Settings metadata
ALTER TABLE studio_project_drafts ADD COLUMN save_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE studio_project_drafts ADD COLUMN game_version TEXT NOT NULL DEFAULT '0.1.0';
ALTER TABLE studio_project_drafts ADD COLUMN publish_version TEXT;
ALTER TABLE studio_project_drafts ADD COLUMN published_version_id TEXT;

ALTER TABLE games ADD COLUMN playability TEXT NOT NULL DEFAULT 'public';
ALTER TABLE games ADD COLUMN max_players INTEGER NOT NULL DEFAULT 16;
ALTER TABLE games ADD COLUMN genre TEXT NOT NULL DEFAULT 'All Genres';
ALTER TABLE games ADD COLUMN allow_private_servers INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_games_playability ON games(playability);
