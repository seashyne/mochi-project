// D1 persistence for live friend presence & community groups (re-exports announcements/Mochi Plus).

import type { FriendRecord } from './socialDb';
export {
  getPlusStatus,
  listAnnouncements,
  markAnnouncementsRead,
  setPlusStatus,
  type AnnouncementRecord,
  type PlusMembershipRecord
} from './socialContentDb';

export type PresenceStatus = 'online' | 'in_game' | 'studio' | 'offline';

export interface FriendWithPresence extends FriendRecord {
  presence: PresenceStatus;
  currentGameId?: string | null;
  currentGameTitle?: string | null;
  currentShard?: number | null;
}

export interface GroupRecord {
  id: string;
  name: string;
  description: string;
  members: number;
  joined: boolean;
  ownerId: string;
  createdAt: string;
}

const PRESENCE_STALE_MS = 120_000;

export async function upsertUserPresence(
  db: D1Database,
  userId: string,
  input: { status: PresenceStatus; gameId?: string | null; shard?: number | null }
): Promise<{ status: PresenceStatus; updatedAt: string }> {
  const now = new Date().toISOString();
  const status: PresenceStatus =
    input.status === 'in_game' || input.status === 'studio' || input.status === 'offline'
      ? input.status
      : 'online';
  const gameId = status === 'in_game' && input.gameId ? input.gameId.slice(0, 80) : null;
  const shard =
    status === 'in_game' && typeof input.shard === 'number' && Number.isFinite(input.shard)
      ? Math.max(0, Math.floor(input.shard))
      : null;

  await db
    .prepare(
      `INSERT INTO user_presence (user_id, status, game_id, room_shard, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         status = excluded.status,
         game_id = excluded.game_id,
         room_shard = excluded.room_shard,
         updated_at = excluded.updated_at`
    )
    .bind(userId, status, gameId, shard, now)
    .run();

  return { status, updatedAt: now };
}

export async function attachFriendPresence(
  db: D1Database,
  friends: FriendRecord[]
): Promise<FriendWithPresence[]> {
  if (friends.length === 0) return [];
  const base = friends.map((f) => ({ ...f, presence: 'online' as PresenceStatus }));
  try {
    const placeholders = friends.map(() => '?').join(',');
    const res = await db
      .prepare(
        `SELECT p.user_id, p.status, p.game_id, p.room_shard, p.updated_at, g.title as game_title
           FROM user_presence p
           LEFT JOIN games g ON g.id = p.game_id OR g.slug = p.game_id
          WHERE p.user_id IN (${placeholders})`
      )
      .bind(...friends.map((f) => f.id))
      .all<{
        user_id: string;
        status: PresenceStatus;
        game_id: string | null;
        room_shard: number | null;
        updated_at: string;
        game_title: string | null;
      }>();

    const byId = new Map((res.results || []).map((r) => [r.user_id, r]));
    const now = Date.now();
    return friends.map((f) => {
      const row = byId.get(f.id);
      if (!row) return { ...f, presence: 'offline' };
      const fresh = now - Date.parse(row.updated_at) <= PRESENCE_STALE_MS;
      const presence: PresenceStatus = fresh ? row.status : 'offline';
      const fallbackTitle = row.game_id === 'lobby' ? 'Mochi Hub Lobby' : row.game_id;
      return {
        ...f,
        presence,
        currentGameId: presence === 'in_game' ? row.game_id : null,
        currentGameTitle: presence === 'in_game' ? (row.game_title || fallbackTitle) : null,
        currentShard: presence === 'in_game' ? row.room_shard : null
      };
    });
  } catch {
    return base;
  }
}

export interface UserPresenceSnapshot {
  presence: PresenceStatus;
  currentGameId: string | null;
  currentGameTitle: string | null;
  currentShard: number | null;
}

export async function getSingleUserPresence(
  db: D1Database,
  userId: string
): Promise<UserPresenceSnapshot> {
  try {
    const row = await db
      .prepare(
        `SELECT p.status, p.game_id, p.room_shard, p.updated_at, g.title as game_title
           FROM user_presence p
           LEFT JOIN games g ON g.id = p.game_id OR g.slug = p.game_id
          WHERE p.user_id = ?
          LIMIT 1`
      )
      .bind(userId)
      .first<{
        status: PresenceStatus;
        game_id: string | null;
        room_shard: number | null;
        updated_at: string;
        game_title: string | null;
      }>();
    if (!row) return { presence: 'offline', currentGameId: null, currentGameTitle: null, currentShard: null };
    const fresh = Date.now() - Date.parse(row.updated_at) <= PRESENCE_STALE_MS;
    const presence: PresenceStatus = fresh ? row.status : 'offline';
    const fallbackTitle = row.game_id === 'lobby' ? 'Mochi Hub Lobby' : row.game_id;
    return {
      presence,
      currentGameId: presence === 'in_game' ? row.game_id : null,
      currentGameTitle: presence === 'in_game' ? (row.game_title || fallbackTitle) : null,
      currentShard: presence === 'in_game' ? row.room_shard : null
    };
  } catch {
    return { presence: 'offline', currentGameId: null, currentGameTitle: null, currentShard: null };
  }
}

export async function listGroups(db: D1Database, userId?: string | null): Promise<GroupRecord[]> {
  const res = await db
    .prepare(
      `SELECT g.id, g.name, g.description, g.owner_id, g.created_at,
              COUNT(gm.user_id) AS member_count,
              MAX(CASE WHEN gm.user_id = ? THEN 1 ELSE 0 END) AS is_member
         FROM groups g
         LEFT JOIN group_members gm ON gm.group_id = g.id
        GROUP BY g.id
        ORDER BY g.created_at DESC
        LIMIT 50`
    )
    .bind(userId ?? '')
    .all<{
      id: string;
      name: string;
      description: string;
      owner_id: string;
      created_at: string;
      member_count: number;
      is_member: number;
    }>();

  return (res.results || []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    members: Number(row.member_count ?? 0),
    joined: Number(row.is_member ?? 0) === 1,
    ownerId: row.owner_id,
    createdAt: row.created_at
  }));
}

export async function createGroup(
  db: D1Database,
  userId: string,
  name: string,
  description: string
): Promise<GroupRecord> {
  const id = `grp_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const cleanName = name.trim().slice(0, 64);
  const cleanDesc = description.trim().slice(0, 240);

  await db
    .prepare(`INSERT INTO groups (id, name, description, owner_id, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(id, cleanName, cleanDesc, userId, now)
    .run();

  await db
    .prepare(`INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)`)
    .bind(id, userId, now)
    .run();

  return {
    id,
    name: cleanName,
    description: cleanDesc,
    members: 1,
    joined: true,
    ownerId: userId,
    createdAt: now
  };
}

export async function toggleGroupMembership(
  db: D1Database,
  userId: string,
  groupId: string
): Promise<{ joined: boolean; members: number } | null> {
  const exists = await db
    .prepare(`SELECT id FROM groups WHERE id = ? LIMIT 1`)
    .bind(groupId)
    .first<{ id: string }>();
  if (!exists) return null;

  const member = await db
    .prepare(`SELECT 1 AS found FROM group_members WHERE group_id = ? AND user_id = ? LIMIT 1`)
    .bind(groupId, userId)
    .first<{ found: number }>();

  const joined = !member?.found;
  if (joined) {
    await db
      .prepare(`INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)`)
      .bind(groupId, userId, new Date().toISOString())
      .run();
  } else {
    await db
      .prepare(`DELETE FROM group_members WHERE group_id = ? AND user_id = ?`)
      .bind(groupId, userId)
      .run();
  }

  const cntRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM group_members WHERE group_id = ?`)
    .bind(groupId)
    .first<{ cnt: number }>();

  return { joined, members: Number(cntRow?.cnt ?? 0) };
}
