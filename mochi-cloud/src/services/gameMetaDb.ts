// Game metadata updates, playability access control, and session telemetry queries.

import type { ExperiencePlayability, Game, GameSession } from '../types/api';
import { findGameByIdOrSlug } from './gameDb';

export interface GameMetadataPatch {
  title?: string;
  slug?: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  previewVideoUrl?: string | null;
  playability?: ExperiencePlayability;
  maxPlayers?: number;
  genre?: string;
  allowPrivateServers?: boolean;
}

export async function updateGameMetadata(
  db: D1Database,
  gameId: string,
  patch: GameMetadataPatch,
  updatedAt = new Date().toISOString()
): Promise<Game | null> {
  const existing = await findGameByIdOrSlug(db, gameId);
  if (!existing) return null;
  const title = patch.title !== undefined ? patch.title : existing.title;
  const slug = patch.slug !== undefined ? patch.slug : existing.slug;
  const description = patch.description !== undefined ? patch.description : existing.description;
  const thumbnailUrl = patch.thumbnailUrl !== undefined ? patch.thumbnailUrl : existing.thumbnailUrl;
  const playability = patch.playability ?? existing.playability ?? 'public';
  const maxPlayers = patch.maxPlayers ?? existing.maxPlayers ?? 16;
  const genre = patch.genre ?? existing.genre ?? 'All Genres';
  const allowPrivateServers = patch.allowPrivateServers ?? existing.allowPrivateServers ?? true;

  await db
    .prepare(
      `UPDATE games SET title = ?, slug = ?, description = ?, thumbnail_url = ?, playability = ?, max_players = ?, genre = ?, allow_private_servers = ?, updated_at = ? WHERE id = ?`
    )
    .bind(
      title,
      slug,
      description,
      thumbnailUrl,
      playability,
      maxPlayers,
      genre,
      allowPrivateServers ? 1 : 0,
      updatedAt,
      existing.id
    )
    .run();

  if (patch.previewVideoUrl !== undefined) {
    try {
      await db
        .prepare('UPDATE games SET preview_video_url = ? WHERE id = ?')
        .bind(patch.previewVideoUrl, existing.id)
        .run();
    } catch { /* Legacy mock DBs may omit preview_video_url column */ }
  }

  return findGameByIdOrSlug(db, existing.id);
}

export async function canAccessGamePlayability(
  db: D1Database,
  game: Game,
  user?: { id: string; role?: string } | null
): Promise<boolean> {
  const playability = game.playability ?? 'public';
  if (playability === 'public') return true;
  if (!user) return false;
  if (game.creatorId === user.id || user.role === 'admin') return true;
  if (playability === 'private') return false;
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?) LIMIT 1`
    )
    .bind(game.creatorId, user.id, user.id, game.creatorId)
    .first<{ ok: number }>();
  return Boolean(row?.ok);
}

export async function recordGameSession(
  db: D1Database,
  session: GameSession
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO game_sessions (id, game_id, user_id, session_token, ip_hash, started_at, ended_at, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      session.id,
      session.gameId,
      session.userId,
      session.sessionToken,
      session.ipHash,
      session.startedAt,
      session.endedAt,
      session.durationSeconds
    )
    .run();

  await db
    .prepare('UPDATE games SET play_count = play_count + 1 WHERE id = ?')
    .bind(session.gameId)
    .run();
}
