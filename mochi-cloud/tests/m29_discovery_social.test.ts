// M29 Cloud API tests: game voting (like/dislike), favorites, server shards browser,
// live friend presence enrichment, D1 groups, announcements, and Mochi Plus.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';

function createM29MockDb(playability = 'public'): D1Database {
  const games = [
    { id: 'g1', playability, slug: 'neon-obby', title: 'Neon Obby', creator_id: 'u1', status: 'published', play_count: 10, created_at: '2026-11-01', updated_at: '2026-11-01' }
  ];
  const users = [
    { id: 'u1', numeric_id: 10001, username: 'alice', display_name: 'Alice', role: 'creator', is_banned: 0 },
    { id: 'u2', numeric_id: 10002, username: 'bob', display_name: 'Bob', role: 'user', is_banned: 0 }
  ];
  const friendships = [{ user_id: 'u1', friend_id: 'u2', created_at: '2026-11-20' }];
  const votes = new Map<string, number>();
  const favorites = new Set<string>();
  const presence = new Map<string, { status: string; game_id: string | null; room_shard: number | null; updated_at: string }>();
  const groups: Array<{ id: string; name: string; description: string; owner_id: string; created_at: string }> = [];
  const members = new Set<string>();
  const announcements = [
    { id: 'n1', tag: 'PLATFORM', title: 'Update', body: 'Details', published_at: '2026-11-22', created_at: '2026-11-22' }
  ];
  const reads = new Set<string>();
  const plus = new Map<string, { tier: string; status: string; started_at: string }>();

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM games g') && q.includes('WHERE g.id = ? OR g.slug = ?')) {
      const target = String(args[0]);
      const match = games.find((g) => g.id === target || g.slug === target);
      return { results: match ? [match] : [] };
    }
    if (q.startsWith('SELECT COALESCE(SUM(CASE WHEN vote = 1')) {
      let likes = 0, dislikes = 0;
      const gid = String(args[0]);
      votes.forEach((v, k) => { if (k.endsWith(`:${gid}`)) { if (v === 1) likes++; else if (v === -1) dislikes++; } });
      return { results: [{ likes, dislikes }] };
    }
    if (q.startsWith('SELECT COUNT(*) AS cnt FROM game_favorites')) {
      const gid = String(args[0]);
      let cnt = 0;
      favorites.forEach((k) => { if (k.endsWith(`:${gid}`)) cnt++; });
      return { results: [{ cnt }] };
    }
    if (q.startsWith('SELECT vote FROM game_votes')) {
      const v = votes.get(`${args[0]}:${args[1]}`);
      return { results: v !== undefined ? [{ vote: v }] : [] };
    }
    if (q.startsWith('SELECT 1 AS found FROM game_favorites')) {
      return { results: favorites.has(`${args[0]}:${args[1]}`) ? [{ found: 1 }] : [] };
    }
    if (q.startsWith('INSERT INTO game_votes')) {
      votes.set(`${args[0]}:${args[1]}`, Number(args[2]));
      return { results: [] };
    }
    if (q.startsWith('DELETE FROM game_votes')) { votes.delete(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.startsWith('INSERT OR IGNORE INTO game_favorites')) { favorites.add(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.startsWith('DELETE FROM game_favorites')) { favorites.delete(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.startsWith('INSERT INTO user_presence')) {
      presence.set(String(args[0]), { status: String(args[1]), game_id: args[2] as string | null, room_shard: args[3] as number | null, updated_at: String(args[4]) });
      return { results: [] };
    }
    if (q.includes('FROM friendships f JOIN users u')) {
      return {
        results: friendships
          .filter((f) => f.user_id === String(args[0]))
          .map((f) => {
            const u = users.find((x) => x.id === f.friend_id)!;
            return { ...u, created_at: f.created_at };
          })
      };
    }
    if (q.includes('FROM user_presence p LEFT JOIN games g')) {
      const results: unknown[] = [];
      for (const uid of args.map(String)) {
        const p = presence.get(uid);
        if (!p) continue;
        const g = games.find((x) => x.id === p.game_id || x.slug === p.game_id);
        results.push({ user_id: uid, ...p, game_title: g?.title ?? null });
      }
      return { results };
    }
    if (q.startsWith('INSERT INTO groups')) { groups.push({ id: String(args[0]), name: String(args[1]), description: String(args[2]), owner_id: String(args[3]), created_at: String(args[4]) }); return { results: [] }; }
    if (q.startsWith('INSERT OR IGNORE INTO group_members')) { members.add(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.startsWith('DELETE FROM group_members')) { members.delete(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.includes('FROM groups g')) {
      const uid = String(args[0]);
      return { results: groups.map((g) => ({ ...g, member_count: Array.from(members).filter((m) => m.startsWith(`${g.id}:`)).length, is_member: members.has(`${g.id}:${uid}`) ? 1 : 0 })) };
    }
    if (q.startsWith('SELECT id FROM groups WHERE id = ?')) { const g = groups.find((x) => x.id === String(args[0])); return { results: g ? [{ id: g.id }] : [] }; }
    if (q.startsWith('SELECT 1 AS found FROM group_members')) { return { results: members.has(`${args[0]}:${args[1]}`) ? [{ found: 1 }] : [] }; }
    if (q.startsWith('SELECT COUNT(*) AS cnt FROM group_members')) { return { results: [{ cnt: Array.from(members).filter((m) => m.startsWith(`${args[0]}:`)).length }] }; }
    if (q.includes('FROM announcements a')) {
      const uid = String(args[0]);
      return { results: announcements.map((a) => ({ ...a, is_read: reads.has(`${uid}:${a.id}`) ? 1 : 0 })) };
    }
    if (q.startsWith('INSERT OR IGNORE INTO announcement_reads')) { reads.add(`${args[0]}:${args[1]}`); return { results: [] }; }
    if (q.startsWith('SELECT tier, status, started_at FROM mochi_plus_memberships')) { const row = plus.get(String(args[0])); return { results: row ? [row] : [] }; }
    if (q.startsWith('INSERT INTO mochi_plus_memberships')) { plus.set(String(args[0]), { tier: 'plus', status: String(args[1]), started_at: String(args[2]) }); return { results: [] }; }
    return { results: [] };
  };

  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...b: unknown[]) { args = b; return stmt; },
        async all<T>() { return exec(sql, args) as D1Result<T>; },
        async first<T>() { return ((exec(sql, args).results || [])[0] ?? null) as T | null; },
        async run() { exec(sql, args); return { success: true }; }
      };
      return stmt;
    }
  } as unknown as D1Database;
}

describe('M29 Game Discovery, Server Shards & D1 Community API', () => {
  it('supports voting, favoriting, live server shard inspection, presence, groups, news & Mochi Plus', async () => {
    const db = createM29MockDb();
    const gameRoomStub = {
      idFromName: (name: string) => name as unknown as DurableObjectId,
      get: (id: unknown) => ({
        fetch: async () => new Response(JSON.stringify({
          activePlayers: String(id).endsWith('#0') ? 3 : 0,
          players: String(id).endsWith('#0') ? ['bob', 'alice', 'charlie'].map((username, i) => ({ id: 'u' + i, username })) : []
        }), { status: 200 })
      })
    } as unknown as DurableObjectNamespace;

    const env = {
      DB: db,
      ASSETS: {} as R2Bucket,
      GAME_ROOM: gameRoomStub,
      ALLOWED_ORIGINS: 'https://tonnam.online',
      API_HOSTNAME: 'api.tonnam.online',
      PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    } as MochiEnv;

    const secret = env.JWT_SECRET!;
    const aliceToken = await signToken({ id: 'u1', username: 'alice', email: 'alice@mochi.local', role: 'creator', exp: Math.floor(Date.now() / 1000) + 3600 }, secret);
    const bobToken = await signToken({ id: 'u2', username: 'bob', email: 'bob@mochi.local', role: 'user', exp: Math.floor(Date.now() / 1000) + 3600 }, secret);

    // 1. Vote & Favorite
    const voteRes = await app.request('/api/v1/games/neon-obby/vote', {
      method: 'POST', headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote: 1 })
    }, env);
    expect(voteRes.status).toBe(200);
    expect(await voteRes.json()).toMatchObject({ likesCount: 1, dislikesCount: 0, userVote: 1 });

    const favRes = await app.request('/api/v1/games/g1/favorite', {
      method: 'POST', headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ favorite: true })
    }, env);
    expect(favRes.status).toBe(200);
    expect(await favRes.json()).toMatchObject({ favoritesCount: 1, isFavorite: true });

    // 2. Server Shards Browser
    const srvRes = await app.request('/api/v1/games/neon-obby/servers', {}, env);
    expect(srvRes.status).toBe(200);
    const srvJson = await srvRes.json() as { servers: Array<{ shard: number; activePlayers: number }> };
    expect(srvJson.servers[0]).toMatchObject({ roomId: 'room_neon-obby#0', shard: 0, activePlayers: 3 });
    expect(srvJson).toMatchObject({ activePlayers: 3 });
    const count = await app.request('/api/v1/games/g1/servers?summary=1', {}, env);
    expect(await count.json()).toEqual({ success: true, gameId: 'g1', activePlayers: 3 });
    const assign = await app.request('/api/v1/rooms/room_g1/assign?shard=0', {}, env);
    expect(await assign.json()).toMatchObject({ roomId: 'room_neon-obby#0' });

    // 3. Live Presence & Enriched Friends
    await app.request('/api/v1/social/presence', {
      method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_game', gameId: 'g1', shard: 2 })
    }, env);
    const friendsRes = await app.request('/api/v1/social/friends', { headers: { Authorization: `Bearer ${aliceToken}` } }, env);
    const friendsJson = await friendsRes.json() as { friends: Array<{ presence: string; currentGameTitle: string; currentShard: number }> };
    expect(friendsJson.friends[0]).toMatchObject({ presence: 'in_game', currentGameTitle: 'Neon Obby', currentShard: 2 });

    // 4. Groups, Announcements, Mochi Plus in D1
    const grpRes = await app.request('/api/v1/social/groups', {
      method: 'POST', headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Builders Guild', description: 'Lua builders' })
    }, env);
    expect(grpRes.status).toBe(201);
    const grpJson = await grpRes.json() as { group: { id: string; members: number } };
    expect(grpJson.group.members).toBe(1);

    const readRes = await app.request('/api/v1/social/announcements/read', {
      method: 'POST', headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: ['n1'] })
    }, env);
    expect(readRes.status).toBe(200);
    const newsRes = await app.request('/api/v1/social/announcements', { headers: { Authorization: `Bearer ${aliceToken}` } }, env);
    const newsJson = await newsRes.json() as { announcements: Array<{ isRead: boolean }> };
    expect(newsJson.announcements[0].isRead).toBe(true);

    const plusRes = await app.request('/api/v1/social/plus', {
      method: 'POST', headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: true })
    }, env);
    expect(plusRes.status).toBe(200);
    expect(await plusRes.json()).toMatchObject({ membership: { active: true } });
  });
});

describe('Public server profile access', () => {
  it('links the verified account, hides restricted rosters, and never trusts a client-supplied profile ID', async () => {
    const secret = 'unit-test-secret-key-32-bytes-minimum-length';
    const env = {
      DB: createM29MockDb('private'), JWT_SECRET: secret,
      GAME_ROOM: {
        idFromName: (name: string) => name,
        get: (name: string) => ({
          fetch: async (req: Request) => {
            const params = new URL(req.url).searchParams;
            return Response.json({ name, id: params.get('playerId'), username: params.get('username'), token: params.get('token') });
          }
        })
      }
    } as unknown as MochiEnv;
    expect((await app.request('/api/v1/games/g1/servers', {}, env)).status).toBe(403);
    const token = await signToken({ id: 'u1', username: 'alice', role: 'creator', exp: Math.floor(Date.now()/1000)+180 }, secret);
    const open = (auth: string) => app.request(
      '/api/v1/rooms/room_g1/ws?shard=1&playerId=u2&username=bob' + auth, { headers: { Upgrade: 'websocket' } }, env
    );
    expect(await (await open('&token=' + token)).json()).toEqual({
      name: 'room_neon-obby#1', id: 'u1', username: 'alice', token: null
    });
    expect((await open('&token=bad')).status).toBe(401);
    env.DB = createM29MockDb();
    expect(await (await open('')).json()).toMatchObject({ id: expect.stringMatching(/^guest:/) });
  });
});
