// Shared mock handlers for games, game_versions, and friendships in mockDb.ts.

import type { StoredGame, StoredUser, StoredVersion } from './mockDb';

export interface GamesMockCollections {
  users: Map<string, StoredUser>;
  games: Map<string, StoredGame>;
  versions: Map<string, StoredVersion & { seq?: number }>;
  friendships: Array<{ user_id: string; friend_id: string }>;
  nextVersionSeq: () => number;
}

export function handleGamesMockSelect(
  q: string,
  boundParams: unknown[],
  cols: GamesMockCollections
): unknown[] | null {
  if (q.includes('FROM games g') && q.includes('WHERE g.id = ? OR g.slug = ?')) {
    const key = String(boundParams[0]);
    const g = Array.from(cols.games.values()).find((x) => x.id === key || x.slug === key);
    if (!g) return [];
    const creator = cols.users.get(g.creator_id);
    const ver = g.current_version_id ? cols.versions.get(g.current_version_id) : undefined;
    return [
      {
        ...g,
        creator_name: creator?.display_name || creator?.username,
        current_version: ver?.version_number
      }
    ];
  }

  if (q.includes('FROM game_versions WHERE game_id = ?')) {
    const list = Array.from(cols.versions.values())
      .filter((v) => v.game_id === String(boundParams[0]))
      .sort(
        (a, b) =>
          b.published_at.localeCompare(a.published_at) ||
          b.created_at.localeCompare(a.created_at) ||
          (b.seq ?? 0) - (a.seq ?? 0)
      );
    return list;
  }

  if (q.includes('FROM friendships WHERE')) {
    const [a, b] = [String(boundParams[0]), String(boundParams[1])];
    const match = cols.friendships.some(
      (f) => (f.user_id === a && f.friend_id === b) || (f.user_id === b && f.friend_id === a)
    );
    return match ? [{ ok: 1 }] : [];
  }

  return null;
}

export function handleGamesMockMutation(
  q: string,
  boundParams: unknown[],
  cols: GamesMockCollections
): boolean {
  if (q.startsWith('INSERT INTO games')) {
    const [
      id, slug, title, description, creator_id, thumbnail_url, status, current_version_id,
      play_count, playability, max_players, genre, allow_private_servers, created_at, updated_at
    ] = boundParams as [
      string, string, string, string | null, string, string | null, StoredGame['status'],
      string | null, number, 'public' | 'friends' | 'private', number, string, number, string, string
    ];
    cols.games.set(id, {
      id,
      slug,
      title,
      description,
      creator_id,
      thumbnail_url,
      status,
      current_version_id,
      play_count,
      playability: playability ?? 'public',
      max_players: Number(max_players ?? 16),
      genre: genre || 'All Genres',
      allow_private_servers: allow_private_servers ?? 1,
      is_featured: 0,
      created_at,
      updated_at
    });
    return true;
  }

  if (q.startsWith('INSERT INTO game_versions')) {
    const [id, game_id, version_number, changelog, bundle_url, manifest_json, status, published_at, created_at] =
      boundParams as [string, string, string, string | null, string, string, 'draft' | 'published' | 'deprecated', string, string];
    cols.versions.set(id, {
      id,
      game_id,
      version_number,
      changelog,
      bundle_url,
      manifest_json,
      status,
      published_at,
      created_at,
      seq: cols.nextVersionSeq()
    });
    return true;
  }

  if (q.startsWith('UPDATE games SET current_version_id = ?')) {
    const [versionId, updatedAt, gameId] = boundParams as [string, string, string];
    const g = cols.games.get(gameId);
    if (g) {
      g.current_version_id = versionId;
      g.status = 'published';
      g.updated_at = updatedAt;
    }
    return true;
  }

  if (q.startsWith('UPDATE games SET title = ?, slug = ?, description = ?, thumbnail_url = ?, playability = ?')) {
    const [title, slug, description, thumbnail_url, playability, max_players, genre, allow_private_servers, updated_at, id] =
      boundParams as [string, string, string | null, string | null, 'public' | 'friends' | 'private', number, string, number, string, string];
    const g = cols.games.get(id);
    if (g) {
      g.title = title;
      g.slug = slug;
      g.description = description;
      g.thumbnail_url = thumbnail_url;
      g.playability = playability;
      g.max_players = Number(max_players);
      g.genre = genre;
      g.allow_private_servers = Number(allow_private_servers);
      g.updated_at = updated_at;
    }
    return true;
  }

  if (q.startsWith('UPDATE games SET play_count = play_count + 1')) {
    const updatedAt = boundParams.length >= 2 ? String(boundParams[0]) : undefined;
    const gameId = String(boundParams[boundParams.length - 1]);
    const g = cols.games.get(gameId);
    if (g) {
      g.play_count += 1;
      if (updatedAt) g.updated_at = updatedAt;
    }
    return true;
  }

  if (q.startsWith('INSERT INTO friendships')) {
    const [user_id, friend_id] = boundParams as [string, string];
    cols.friendships.push({ user_id, friend_id });
    return true;
  }

  return false;
}
