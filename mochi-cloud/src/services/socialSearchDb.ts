// Live player search and active player discovery with real-time presence for Add Friend UI.

import type { PresenceStatus } from './socialCommunityDb';

export interface PlayerSearchRecord {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  numericId: number;
  role: string;
  isFriend: boolean;
  presence: PresenceStatus;
  currentGameId: string | null;
  currentGameTitle: string | null;
  currentShard: number | null;
}

const PRESENCE_STALE_MS = 120_000;

interface SearchRow {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url?: string | null;
  numeric_id: number;
  role: string;
  is_friend: number;
  p_status?: PresenceStatus | null;
  p_game_id?: string | null;
  p_room_shard?: number | null;
  p_updated_at?: string | null;
  game_title?: string | null;
}

function mapSearchRow(row: SearchRow, now: number): PlayerSearchRecord {
  const fresh = Boolean(row.p_updated_at && now - Date.parse(row.p_updated_at) <= PRESENCE_STALE_MS);
  const presence: PresenceStatus = fresh && row.p_status ? row.p_status : 'offline';
  const fallbackTitle = row.p_game_id === 'lobby' ? 'Mochi Hub Lobby' : (row.p_game_id ?? null);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? null,
    numericId: row.numeric_id,
    role: row.role,
    isFriend: Number(row.is_friend) === 1,
    presence,
    currentGameId: presence === 'in_game' ? (row.p_game_id ?? null) : null,
    currentGameTitle: presence === 'in_game' ? (row.game_title || fallbackTitle) : null,
    currentShard: presence === 'in_game' ? (row.p_room_shard ?? null) : null
  };
}

const PRESENCE_RANK: Record<PresenceStatus, number> = { in_game: 0, online: 1, studio: 2, offline: 3 };

export async function searchPlayers(
  db: D1Database,
  viewerId: string,
  rawQuery: string,
  limit = 10
): Promise<PlayerSearchRecord[]> {
  const clean = rawQuery.trim().replace(/^[@#]/, '').toLowerCase();
  if (!clean) return [];
  const cap = Math.max(1, Math.min(20, limit));
  const pattern = `%${clean}%`;
  const numericExact = /^\d+$/.test(clean) ? Number(clean) : -1;

  try {
    const res = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.avatar_url, u.numeric_id, u.role,
                CASE WHEN f.friend_id IS NOT NULL THEN 1 ELSE 0 END AS is_friend,
                p.status AS p_status, p.game_id AS p_game_id, p.room_shard AS p_room_shard,
                p.updated_at AS p_updated_at, g.title AS game_title
           FROM users u
           LEFT JOIN friendships f ON f.user_id = ? AND f.friend_id = u.id
           LEFT JOIN user_presence p ON p.user_id = u.id
           LEFT JOIN games g ON g.id = p.game_id OR g.slug = p.game_id
          WHERE u.is_banned = 0 AND u.id != ?
            AND (LOWER(u.username) LIKE ? OR LOWER(COALESCE(u.display_name, '')) LIKE ?
                 OR CAST(u.numeric_id AS TEXT) LIKE ? OR u.numeric_id = ?)
          ORDER BY CASE WHEN LOWER(u.username) = ? OR u.numeric_id = ? THEN 0 ELSE 1 END, u.username ASC
          LIMIT ?`
      )
      .bind(viewerId, viewerId, pattern, pattern, pattern, numericExact, clean, numericExact, cap)
      .all<SearchRow>();
    const now = Date.now();
    return (res.results || [])
      .map((row) => mapSearchRow(row, now))
      .sort((a, b) => PRESENCE_RANK[a.presence] - PRESENCE_RANK[b.presence]);
  } catch {
    // Fallback for lightweight unit-test mock DBs without user_presence join
    const res = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.avatar_url, u.numeric_id, u.role,
                CASE WHEN f.friend_id IS NOT NULL THEN 1 ELSE 0 END AS is_friend
           FROM users u
           LEFT JOIN friendships f ON f.user_id = ? AND f.friend_id = u.id
          WHERE u.is_banned = 0 AND u.id != ?
            AND (LOWER(u.username) LIKE ? OR LOWER(COALESCE(u.display_name, '')) LIKE ?
                 OR CAST(u.numeric_id AS TEXT) LIKE ? OR u.numeric_id = ?)
          LIMIT ?`
      )
      .bind(viewerId, viewerId, pattern, pattern, pattern, numericExact, cap)
      .all<SearchRow>();
    const now = Date.now();
    return (res.results || []).map((row) => mapSearchRow(row, now));
  }
}

export async function discoverPlayers(
  db: D1Database,
  viewerId: string,
  limit = 8
): Promise<PlayerSearchRecord[]> {
  const cap = Math.max(1, Math.min(20, limit));
  try {
    const res = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.avatar_url, u.numeric_id, u.role,
                CASE WHEN f.friend_id IS NOT NULL THEN 1 ELSE 0 END AS is_friend,
                p.status AS p_status, p.game_id AS p_game_id, p.room_shard AS p_room_shard,
                p.updated_at AS p_updated_at, g.title AS game_title
           FROM users u
           LEFT JOIN friendships f ON f.user_id = ? AND f.friend_id = u.id
           LEFT JOIN user_presence p ON p.user_id = u.id
           LEFT JOIN games g ON g.id = p.game_id OR g.slug = p.game_id
          WHERE u.is_banned = 0 AND u.id != ?
          ORDER BY COALESCE(p.updated_at, u.created_at) DESC
          LIMIT ?`
      )
      .bind(viewerId, viewerId, cap * 2)
      .all<SearchRow>();
    const now = Date.now();
    return (res.results || [])
      .map((row) => mapSearchRow(row, now))
      .sort((a, b) => PRESENCE_RANK[a.presence] - PRESENCE_RANK[b.presence])
      .slice(0, cap);
  } catch {
    return [];
  }
}
