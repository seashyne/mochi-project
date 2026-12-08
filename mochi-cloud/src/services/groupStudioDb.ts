// D1 queries for Community Groups Detail, Member Roles + Avatars, and Group Game Co-Creation.

import { findStudioDraftById, type StudioDraftRecord } from './draftDb';
import type { Game } from '../types/api';

export type GroupRole = 'owner' | 'developer' | 'member';

export interface GroupMemberDetail {
  userId: string;
  username: string;
  displayName: string | null;
  numericId: number;
  avatarUrl: string | null;
  role: GroupRole;
  joinedAt: string;
  presence: 'online' | 'in_game' | 'studio' | 'offline';
}

export interface GroupDetailPayload {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  membersCount: number;
  joined: boolean;
  myRole: GroupRole | null;
  createdAt: string;
  members: GroupMemberDetail[];
  projects: (StudioDraftRecord & { groupName?: string | null })[];
  games: Pick<Game, 'id' | 'slug' | 'title' | 'description' | 'thumbnailUrl' | 'playCount' | 'genre' | 'creatorName'>[];
}

function normalizeRole(raw: string | null | undefined, isOwner: boolean): GroupRole {
  if (isOwner || raw === 'owner') return 'owner';
  if (raw === 'developer' || raw === 'editor') return 'developer';
  return 'member';
}

export async function getGroupMemberRole(
  db: D1Database,
  groupId: string,
  userId: string
): Promise<GroupRole | null> {
  try {
    const group = await db
      .prepare('SELECT owner_id FROM groups WHERE id = ? LIMIT 1')
      .bind(groupId)
      .first<{ owner_id: string }>();
    if (!group) return null;
    if (group.owner_id === userId) return 'owner';

    const row = await db
      .prepare('SELECT role FROM group_members WHERE group_id = ? AND user_id = ? LIMIT 1')
      .bind(groupId, userId)
      .first<{ role: string }>();
    if (!row) return null;
    return normalizeRole(row.role, false);
  } catch {
    return null;
  }
}

export async function canEditGroupProject(
  db: D1Database,
  groupId: string,
  userId: string
): Promise<boolean> {
  const role = await getGroupMemberRole(db, groupId, userId);
  return role === 'owner' || role === 'developer';
}

export async function canEditDraftRecord(
  db: D1Database,
  draft: { creatorId: string; groupId?: string | null },
  user: { id: string; role?: string | null },
  collaboratorRole: 'editor' | 'viewer' | null
): Promise<boolean> {
  if (draft.creatorId === user.id || user.role === 'admin' || collaboratorRole === 'editor') return true;
  return Boolean(draft.groupId && (await canEditGroupProject(db, draft.groupId, user.id)));
}

export async function canManageGroupGame(
  db: D1Database,
  game: { creatorId: string; groupId?: string | null },
  user: { id: string; role?: string | null }
): Promise<boolean> {
  if (game.creatorId === user.id || user.role === 'admin') return true;
  return Boolean(game.groupId && (await canEditGroupProject(db, game.groupId, user.id)));
}

export async function getGroupDetail(
  db: D1Database,
  groupId: string,
  viewerUserId?: string | null
): Promise<GroupDetailPayload | null> {
  const group = await db
    .prepare('SELECT id, name, description, owner_id, created_at FROM groups WHERE id = ? LIMIT 1')
    .bind(groupId)
    .first<{ id: string; name: string; description: string; owner_id: string; created_at: string }>();
  if (!group) return null;

  let memberRows: {
    user_id: string;
    role: string;
    joined_at: string;
    username: string;
    display_name: string | null;
    numeric_id: number | null;
    avatar_url?: string | null;
    status?: string | null;
    updated_at?: string | null;
  }[] = [];

  try {
    const res = await db
      .prepare(
        `SELECT gm.user_id, gm.role, gm.joined_at, u.username, u.display_name, u.numeric_id, u.avatar_url,
                p.status, p.updated_at
           FROM group_members gm
           JOIN users u ON u.id = gm.user_id
           LEFT JOIN user_presence p ON p.user_id = gm.user_id
          WHERE gm.group_id = ?
          ORDER BY CASE WHEN gm.role = 'owner' THEN 0 WHEN gm.role = 'developer' THEN 1 ELSE 2 END, gm.joined_at ASC
          LIMIT 60`
      )
      .bind(groupId)
      .all<typeof memberRows[number]>();
    memberRows = res.results || [];
  } catch {
    const res = await db
      .prepare(
        `SELECT gm.user_id, gm.role, gm.joined_at, u.username, u.display_name, u.numeric_id
           FROM group_members gm
           JOIN users u ON u.id = gm.user_id
          WHERE gm.group_id = ?
          LIMIT 60`
      )
      .bind(groupId)
      .all<typeof memberRows[number]>();
    memberRows = res.results || [];
  }

  const now = Date.now();
  const members: GroupMemberDetail[] = memberRows.map((row) => {
    const fresh = row.updated_at ? now - Date.parse(row.updated_at) <= 120_000 : false;
    const rawPresence = fresh && row.status ? row.status : 'offline';
    const presence = rawPresence === 'in_game' || rawPresence === 'studio' || rawPresence === 'online'
      ? rawPresence
      : 'offline';
    return {
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      numericId: row.numeric_id || 1,
      avatarUrl: row.avatar_url ?? null,
      role: normalizeRole(row.role, row.user_id === group.owner_id),
      joinedAt: row.joined_at,
      presence
    };
  });

  const myRole = viewerUserId
    ? viewerUserId === group.owner_id
      ? 'owner'
      : members.find((m) => m.userId === viewerUserId)?.role ?? null
    : null;

  let projects: (StudioDraftRecord & { groupName?: string | null })[] = [];
  try {
    const draftIdsRes = await db
      .prepare('SELECT id FROM studio_project_drafts WHERE group_id = ? ORDER BY updated_at DESC LIMIT 30')
      .bind(groupId)
      .all<{ id: string }>();
    const loaded = await Promise.all((draftIdsRes.results || []).map((r) => findStudioDraftById(db, r.id)));
    projects = loaded
      .filter((d): d is StudioDraftRecord => Boolean(d))
      .map((d) => ({ ...d, groupName: group.name }));
  } catch {
    projects = [];
  }

  let games: GroupDetailPayload['games'] = [];
  try {
    const gamesRes = await db
      .prepare(
        `SELECT g.id, g.slug, g.title, g.description, g.thumbnail_url, g.play_count, g.genre, u.display_name as creator_name
           FROM games g
           LEFT JOIN users u ON u.id = g.creator_id
          WHERE g.group_id = ? AND g.status = 'published'
          ORDER BY g.updated_at DESC
          LIMIT 30`
      )
      .bind(groupId)
      .all<{
        id: string;
        slug: string;
        title: string;
        description: string | null;
        thumbnail_url: string | null;
        play_count: number;
        genre: string | null;
        creator_name: string | null;
      }>();
    games = (gamesRes.results || []).map((g) => ({
      id: g.id,
      slug: g.slug,
      title: g.title,
      description: g.description,
      thumbnailUrl: g.thumbnail_url,
      playCount: Number(g.play_count ?? 0),
      genre: g.genre || undefined,
      creatorName: g.creator_name || group.name
    }));
  } catch {
    games = [];
  }

  return {
    id: group.id,
    name: group.name,
    description: group.description,
    ownerId: group.owner_id,
    membersCount: members.length,
    joined: Boolean(myRole),
    myRole,
    createdAt: group.created_at,
    members,
    projects,
    games
  };
}

export async function updateGroupMemberRole(
  db: D1Database,
  groupId: string,
  targetUserId: string,
  nextRole: 'developer' | 'member'
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?')
    .bind(nextRole, groupId, targetUserId)
    .run();
  return Boolean(res.meta && res.meta.changes && res.meta.changes > 0);
}

export async function removeGroupMember(
  db: D1Database,
  groupId: string,
  targetUserId: string
): Promise<boolean> {
  const res = await db
    .prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?')
    .bind(groupId, targetUserId)
    .run();
  return Boolean(res.meta && res.meta.changes && res.meta.changes > 0);
}

export async function listGroupDraftsForMember(
  db: D1Database,
  userId: string
): Promise<(StudioDraftRecord & { groupName: string })[]> {
  try {
    const res = await db
      .prepare(
        `SELECT d.id, g.name as group_name
           FROM studio_project_drafts d
           JOIN groups g ON g.id = d.group_id
           JOIN group_members gm ON gm.group_id = g.id
          WHERE gm.user_id = ? AND (gm.role IN ('owner', 'developer') OR g.owner_id = ?) AND d.creator_id <> ?
          ORDER BY d.updated_at DESC
          LIMIT 30`
      )
      .bind(userId, userId, userId)
      .all<{ id: string; group_name: string }>();
    const results = await Promise.all(
      (res.results || []).map(async (r) => {
        const draft = await findStudioDraftById(db, r.id);
        return draft ? { ...draft, groupName: r.group_name } : null;
      })
    );
    return results.filter((x): x is StudioDraftRecord & { groupName: string } => Boolean(x));
  } catch {
    return [];
  }
}
