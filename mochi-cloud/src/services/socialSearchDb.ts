// Live player search for Add Friend autocomplete backed by D1 users + friendships tables.

export interface PlayerSearchRecord {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  numericId: number;
  role: string;
  isFriend: boolean;
}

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

  const res = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.numeric_id, u.role,
              CASE WHEN f.friend_id IS NOT NULL THEN 1 ELSE 0 END AS is_friend
         FROM users u
         LEFT JOIN friendships f ON f.user_id = ? AND f.friend_id = u.id
        WHERE u.is_banned = 0
          AND u.id != ?
          AND (
            LOWER(u.username) LIKE ?
            OR LOWER(COALESCE(u.display_name, '')) LIKE ?
            OR CAST(u.numeric_id AS TEXT) LIKE ?
            OR u.numeric_id = ?
          )
        ORDER BY
          CASE WHEN LOWER(u.username) = ? OR u.numeric_id = ? THEN 0 ELSE 1 END,
          u.username ASC
        LIMIT ?`
    )
    .bind(viewerId, viewerId, pattern, pattern, pattern, numericExact, clean, numericExact, cap)
    .all<{
      id: string;
      username: string;
      display_name: string | null;
      avatar_url?: string | null;
      numeric_id: number;
      role: string;
      is_friend: number;
    }>();

  return (res.results || []).map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? null,
    numericId: row.numeric_id,
    role: row.role,
    isFriend: Number(row.is_friend) === 1
  }));
}
