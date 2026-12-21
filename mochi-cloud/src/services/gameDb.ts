import { ExperiencePlayability, Game, GameVersion } from '../types/api';
import {
  updateGameMetadata,
  canAccessGamePlayability,
  recordGameSession,
  type GameMetadataPatch
} from './gameMetaDb';

export {
  updateGameMetadata,
  canAccessGamePlayability,
  recordGameSession,
  type GameMetadataPatch
};

export interface GameRow {
  id: string;
  numeric_id?: number | null;
  slug: string;
  title: string;
  description: string | null;
  creator_id: string;
  group_id?: string | null;
  group_name?: string | null;
  thumbnail_url: string | null;
  preview_video_url?: string | null;
  status: 'draft' | 'published' | 'rejected' | 'archived';
  current_version_id: string | null;
  play_count: number;
  playability?: ExperiencePlayability | null;
  max_players?: number | null;
  genre?: string | null;
  allow_private_servers?: number | null;
  is_featured?: number | null;
  created_at: string;
  updated_at: string;
  creator_name?: string;
  current_version?: string;
}

export interface GameVersionRow {
  id: string;
  game_id: string;
  version_number: string;
  changelog: string | null;
  bundle_url: string;
  manifest_json: string;
  status: 'draft' | 'published' | 'deprecated';
  published_at: string;
  created_at: string;
}

export function mapGameRow(row: GameRow): Game {
  const playability: ExperiencePlayability =
    row.playability === 'friends' || row.playability === 'private' ? row.playability : 'public';
  const rawMax = Number(row.max_players);
  const maxPlayers = Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(60, Math.round(rawMax)) : 16;
  const numericId =
    typeof row.numeric_id === 'number' && row.numeric_id > 0
      ? row.numeric_id
      : /^\d+$/.test(row.id)
        ? Number(row.id)
        : undefined;
  return {
    id: row.id,
    numericId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    creatorId: row.creator_id,
    groupId: row.group_id ?? null,
    groupName: row.group_name ?? null,
    thumbnailUrl: row.thumbnail_url,
    previewVideoUrl: row.preview_video_url ?? null,
    status: row.status,
    currentVersionId: row.current_version_id,
    playCount: row.play_count,
    playability,
    maxPlayers,
    genre: row.genre || 'All Genres',
    allowPrivateServers: row.allow_private_servers === undefined || row.allow_private_servers === null
      ? true
      : Number(row.allow_private_servers) === 1,
    isFeatured: row.is_featured === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    creatorName: row.creator_name,
    currentVersion: row.current_version
  };
}

export function mapVersionRow(row: GameVersionRow): GameVersion {
  return {
    id: row.id,
    gameId: row.game_id,
    versionNumber: row.version_number,
    changelog: row.changelog,
    bundleUrl: row.bundle_url,
    manifestJson: row.manifest_json,
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at
  };
}

export async function listGames(
  db: D1Database,
  options: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    creatorId?: string;
    includeUnlisted?: boolean;
  } = {}
): Promise<{ games: Game[]; total: number }> {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 20));
  const offset = (page - 1) * limit;

  let whereClauses: string[] = [];
  const params: unknown[] = [];

  if (options.status) {
    whereClauses.push('g.status = ?');
    params.push(options.status);
  } else {
    whereClauses.push("g.status = 'published'");
  }

  if (!options.includeUnlisted) {
    whereClauses.push("g.playability = 'public'");
  }

  if (options.creatorId) {
    whereClauses.push('g.creator_id = ?');
    params.push(options.creatorId);
  }

  if (options.search) {
    whereClauses.push('(g.title LIKE ? OR g.description LIKE ?)');
    const searchTerm = `%${options.search}%`;
    params.push(searchTerm, searchTerm);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const countQuery = `SELECT COUNT(*) as count FROM games g ${whereSql}`;
  const countRow = await db.prepare(countQuery).bind(...params).first<{ count: number }>();
  const total = countRow?.count || 0;

  const selectQuery = `
    SELECT g.*, u.display_name as creator_name, v.version_number as current_version
    FROM games g
    LEFT JOIN users u ON g.creator_id = u.id
    LEFT JOIN game_versions v ON g.current_version_id = v.id
    ${whereSql}
    ORDER BY g.created_at DESC
    LIMIT ? OFFSET ?
  `;

  try {
    const withGroup = `
      SELECT g.*, u.display_name as creator_name, v.version_number as current_version, grp.name as group_name
      FROM games g
      LEFT JOIN users u ON g.creator_id = u.id
      LEFT JOIN game_versions v ON g.current_version_id = v.id
      LEFT JOIN groups grp ON g.group_id = grp.id
      ${whereSql}
      ORDER BY g.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const rows = await db.prepare(withGroup).bind(...params, limit, offset).all<GameRow>();
    return { games: (rows.results || []).map(mapGameRow), total };
  } catch {
    const rows = await db.prepare(selectQuery).bind(...params, limit, offset).all<GameRow>();
    return { games: (rows.results || []).map(mapGameRow), total };
  }
}

export async function findGameByIdOrSlug(db: D1Database, idOrSlug: string): Promise<Game | null> {
  const clean = idOrSlug.trim().replace(/^#/, '');
  const asNum = /^\d+$/.test(clean) ? Number(clean) : null;
  try {
    const query = `
      SELECT g.*, u.display_name as creator_name, v.version_number as current_version, grp.name as group_name
      FROM games g
      LEFT JOIN users u ON g.creator_id = u.id
      LEFT JOIN game_versions v ON g.current_version_id = v.id
      LEFT JOIN groups grp ON g.group_id = grp.id
      WHERE g.id = ? OR g.slug = ?${asNum !== null ? ' OR g.numeric_id = ?' : ''}
      LIMIT 1
    `;
    const stmt = asNum !== null ? db.prepare(query).bind(clean, clean, asNum) : db.prepare(query).bind(clean, clean);
    const row = await stmt.first<GameRow>();
    return row ? mapGameRow(row) : null;
  } catch {
    const fallback = `
      SELECT g.*, u.display_name as creator_name, v.version_number as current_version
      FROM games g LEFT JOIN users u ON g.creator_id = u.id LEFT JOIN game_versions v ON g.current_version_id = v.id
      WHERE g.id = ? OR g.slug = ? LIMIT 1
    `;
    const row = await db.prepare(fallback).bind(clean, clean).first<GameRow>();
    return row ? mapGameRow(row) : null;
  }
}

export async function createGame(db: D1Database, game: Game): Promise<Game> {
  const playability: ExperiencePlayability = game.playability ?? 'public';
  const maxPlayers = game.maxPlayers ?? 16;
  const genre = game.genre ?? 'All Genres';
  const allowPrivateServers = game.allowPrivateServers !== false;
  await db
    .prepare(
      `INSERT INTO games (id, slug, title, description, creator_id, thumbnail_url, status, current_version_id, play_count, playability, max_players, genre, allow_private_servers, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      game.id, game.slug, game.title, game.description, game.creatorId, game.thumbnailUrl,
      game.status, game.currentVersionId, game.playCount, playability, maxPlayers, genre,
      allowPrivateServers ? 1 : 0, game.createdAt, game.updatedAt
    )
    .run();
  if (typeof game.numericId === 'number' && game.numericId > 0) {
    try { await db.prepare('UPDATE games SET numeric_id = ? WHERE id = ?').bind(game.numericId, game.id).run(); } catch { /* Legacy DB */ }
  }
  let resolvedGroupName: string | null = game.groupName ?? null;
  if (game.groupId) {
    try {
      await db.prepare('UPDATE games SET group_id = ? WHERE id = ?').bind(game.groupId, game.id).run();
      if (!resolvedGroupName) {
        const grp = await db
          .prepare('SELECT name FROM groups WHERE id = ? LIMIT 1')
          .bind(game.groupId)
          .first<{ name: string }>();
        resolvedGroupName = grp?.name ?? null;
      }
    } catch { /* Legacy mock DBs may omit group_id column */ }
  }
  if (game.previewVideoUrl) {
    try {
      await db.prepare('UPDATE games SET preview_video_url = ? WHERE id = ?').bind(game.previewVideoUrl, game.id).run();
    } catch { /* Legacy mock DBs may omit preview_video_url column */ }
  }
  return { ...game, groupName: resolvedGroupName, previewVideoUrl: game.previewVideoUrl ?? null, playability, maxPlayers, genre, allowPrivateServers };
}

export async function createGameVersion(
  db: D1Database,
  version: GameVersion,
  metadataPatch?: GameMetadataPatch
): Promise<GameVersion> {
  await db
    .prepare(
      `INSERT INTO game_versions (id, game_id, version_number, changelog, bundle_url, manifest_json, status, published_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      version.id,
      version.gameId,
      version.versionNumber,
      version.changelog,
      version.bundleUrl,
      version.manifestJson,
      version.status,
      version.publishedAt,
      version.createdAt
    )
    .run();

  await db
    .prepare(
      `UPDATE games SET current_version_id = ?, status = 'published', updated_at = ? WHERE id = ?`
    )
    .bind(version.id, version.publishedAt, version.gameId)
    .run();

  if (metadataPatch && Object.keys(metadataPatch).length > 0) {
    await updateGameMetadata(db, version.gameId, metadataPatch, version.publishedAt);
  }

  return version;
}

export async function listGameVersionsByGameId(
  db: D1Database,
  gameId: string
): Promise<GameVersion[]> {
  const rows = await db
    .prepare('SELECT * FROM game_versions WHERE game_id = ? ORDER BY published_at DESC, created_at DESC, rowid DESC')
    .bind(gameId)
    .all<GameVersionRow>();
  return (rows.results || []).map(mapVersionRow);
}
