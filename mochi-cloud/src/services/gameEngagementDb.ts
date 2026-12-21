// D1 queries and Durable Object shard probing for game likes/dislikes,
// favorites, and active server browser listings.

import { resolveRoomTransport } from './roomRouting';
import type { MochiEnv } from '../types/env';
import { DEFAULT_ROOM_CAPACITY, MAX_ROOM_SHARDS, shardRoomId } from './roomShards';

export interface GameEngagementStats {
  gameId: string;
  likesCount: number;
  dislikesCount: number;
  favoritesCount: number;
  userVote: -1 | 0 | 1;
  isFavorite: boolean;
}

export interface LiveServerShard {
  roomId: string;
  shard: number;
  activePlayers: number;
  capacity: number;
  players: Array<{ id: string; username: string }>;
}

export async function getGameEngagement(
  db: D1Database,
  gameId: string,
  userId?: string | null
): Promise<GameEngagementStats> {
  const voteRow = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END), 0) AS likes,
         COALESCE(SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END), 0) AS dislikes
       FROM game_votes WHERE game_id = ?`
    )
    .bind(gameId)
    .first<{ likes: number; dislikes: number }>();

  const favRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM game_favorites WHERE game_id = ?`)
    .bind(gameId)
    .first<{ cnt: number }>();

  let userVote: -1 | 0 | 1 = 0;
  let isFavorite = false;

  if (userId) {
    const myVote = await db
      .prepare(`SELECT vote FROM game_votes WHERE user_id = ? AND game_id = ? LIMIT 1`)
      .bind(userId, gameId)
      .first<{ vote: number }>();
    if (myVote?.vote === 1) userVote = 1;
    else if (myVote?.vote === -1) userVote = -1;

    const myFav = await db
      .prepare(`SELECT 1 AS found FROM game_favorites WHERE user_id = ? AND game_id = ? LIMIT 1`)
      .bind(userId, gameId)
      .first<{ found: number }>();
    isFavorite = Boolean(myFav?.found);
  }

  return {
    gameId,
    likesCount: Number(voteRow?.likes ?? 0),
    dislikesCount: Number(voteRow?.dislikes ?? 0),
    favoritesCount: Number(favRow?.cnt ?? 0),
    userVote,
    isFavorite
  };
}

export async function setGameVote(
  db: D1Database,
  userId: string,
  gameId: string,
  vote: -1 | 0 | 1
): Promise<GameEngagementStats> {
  const now = new Date().toISOString();
  if (vote === 0) {
    await db
      .prepare(`DELETE FROM game_votes WHERE user_id = ? AND game_id = ?`)
      .bind(userId, gameId)
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO game_votes (user_id, game_id, vote, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, game_id) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at`
      )
      .bind(userId, gameId, vote, now, now)
      .run();
  }
  return getGameEngagement(db, gameId, userId);
}

export async function toggleGameFavorite(
  db: D1Database,
  userId: string,
  gameId: string,
  desired?: boolean
): Promise<GameEngagementStats> {
  const existing = await db
    .prepare(`SELECT 1 AS found FROM game_favorites WHERE user_id = ? AND game_id = ? LIMIT 1`)
    .bind(userId, gameId)
    .first<{ found: number }>();
  const shouldFavorite = typeof desired === 'boolean' ? desired : !existing?.found;

  if (shouldFavorite) {
    await db
      .prepare(`INSERT OR IGNORE INTO game_favorites (user_id, game_id, created_at) VALUES (?, ?, ?)`)
      .bind(userId, gameId, new Date().toISOString())
      .run();
  } else {
    await db
      .prepare(`DELETE FROM game_favorites WHERE user_id = ? AND game_id = ?`)
      .bind(userId, gameId)
      .run();
  }

  return getGameEngagement(db, gameId, userId);
}

export async function readPublicServers(
  env: MochiEnv,
  baseRoomKey: string,
  capacity: number = DEFAULT_ROOM_CAPACITY
): Promise<{ servers: LiveServerShard[]; activePlayers: number | null }> {
  const safeCapacity = Number.isFinite(capacity) && capacity >= 1 ? Math.round(capacity) : DEFAULT_ROOM_CAPACITY;
  // Dedicated rooms do not publish their roster to Durable Objects.
  const plan = resolveRoomTransport(env, { roomId: baseRoomKey, shard: 0, capacity: safeCapacity });
  if (plan.transport === 'dedicated-rust' || !env.GAME_ROOM || typeof env.GAME_ROOM.idFromName !== 'function') {
    return { servers: [], activePlayers: null };
  }

  // The allocator assigns the overflow room at MAX_ROOM_SHARDS when all regular rooms fill.
  const probes = Array.from({ length: MAX_ROOM_SHARDS + 1 }, async (_, shard) => {
    const roomId = shardRoomId(baseRoomKey, shard);
    try {
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
      const res = await stub.fetch(new Request('https://room.internal/state'));
      if (!res.ok) return null;
      const data = (await res.json()) as {
        activePlayers?: number;
        players?: Array<{ id: string; username: string }>;
      };
      const count = data.activePlayers;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return null;
      const players = (data.players ?? []).map(({ id, username }) => ({ id, username }));
      return { roomId, shard, activePlayers: count, capacity: safeCapacity, players };
    } catch {
      return null;
    }
  });

  const resolved = (await Promise.all(probes)).filter((s): s is LiveServerShard => s !== null);
  // Count before trimming the server browser preview. One user can have tabs in multiple rooms.
  const ids = new Set<string>();
  let complete = resolved.length === probes.length;
  for (const room of resolved) {
    if (room.players.length !== room.activePlayers) complete = false;
    for (const player of room.players) {
      if (!player.id) complete = false;
      else ids.add(player.id);
    }
  }
  const servers = resolved
    .filter(room => room.activePlayers > 0 || room.shard === 0)
    .map(room => ({ ...room, players: room.players.filter(player => !player.id?.startsWith('guest:')).slice(0, 12) }));
  return { servers, activePlayers: complete ? ids.size : null };
}
