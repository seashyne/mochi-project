// M4-2 R4 regression tests for Cloud fixes (Fixes 1, 2, 4, 5).

import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { createDraftMockDb } from './mockDraftDb';
import {
  DEFAULT_EXPERIENCE_SETTINGS,
  normalizeExperienceSettings
} from '../src/services/experienceSettingsValidation';
import type { MochiEnv } from '../src/types/env';

function createCloudTestDb(): D1Database {
  const base = createDraftMockDb();
  const privateServers: Array<Record<string, unknown>> = [];
  const origPrepare = base.prepare.bind(base);

  base.prepare = (query: string) => {
    const q = query.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM private_servers') || q.includes('INTO private_servers')) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...params: unknown[]) {
          bound = params;
          return stmt;
        },
        async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
          if (q.includes('FROM private_servers WHERE access_code = ?')) {
            const match = privateServers.find((s) => s.access_code === String(bound[0]) && s.active === 1);
            return { results: (match ? [match] : []) as T[], success: true, meta: {} as D1Result<T>['meta'] };
          }
          if (q.includes('FROM private_servers WHERE game_id = ?')) {
            const list = privateServers.filter((s) => s.game_id === String(bound[0]) && s.owner_id === String(bound[1]));
            return { results: list as T[], success: true, meta: {} as D1Result<T>['meta'] };
          }
          return { results: [] as T[], success: true, meta: {} as D1Result<T>['meta'] };
        },
        async first<T = unknown>(): Promise<T | null> {
          const res = await stmt.all<T>();
          return res.results?.[0] ?? null;
        },
        async run(): Promise<D1Result<unknown>> {
          if (q.startsWith('INSERT INTO private_servers')) {
            privateServers.push({
              id: bound[0],
              game_id: bound[1],
              owner_id: bound[2],
              access_code: bound[3],
              name: bound[4],
              max_players: bound[5],
              active: 1,
              created_at: bound[6]
            });
          }
          return { results: [], success: true, meta: { changes: 1 } as D1Result<unknown>['meta'] };
        }
      };
      return stmt as unknown as D1PreparedStatement;
    }
    return origPrepare(query);
  };

  return base;
}

describe('M4-2 R4 Cloud Regression Suite', () => {
  let env: MochiEnv;
  let ownerToken: string;
  let ownerId: string;
  let friendToken: string;
  let friendId: string;
  let strangerToken: string;

  async function registerUser(username: string, email: string) {
    await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password: 'password123', displayName: username })
    }, env);
    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?')
      .bind(email).first<{ code: string }>();
    const res = await app.request('/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: otp!.code })
    }, env);
    return (await res.json()) as { token: string; user: { id: string } };
  }

  beforeEach(async () => {
    env = {
      DB: createCloudTestDb(),
      ASSETS: {} as R2Bucket,
      GAME_ROOM: {
        idFromName: (name: string) => name,
        get: (name: string) => ({
          fetch: async () => new Response(JSON.stringify({ routedRoomId: name, activePlayers: 0 }), { status: 200 })
        })
      } as unknown as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://game.lenout.com',
      API_HOSTNAME: 'api-game.lenout.com',
      PUBLIC_ASSETS_URL: 'https://assets-game.lenout.com',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };
    const u1 = await registerUser('owner1', 'owner1@mochi.dev');
    ownerToken = u1.token;
    ownerId = u1.user.id;
    const u2 = await registerUser('friend1', 'friend1@mochi.dev');
    friendToken = u2.token;
    friendId = u2.user.id;
    const u3 = await registerUser('stranger1', 'stranger1@mochi.dev');
    strangerToken = u3.token;
    await env.DB.prepare('INSERT INTO friendships (user_id, friend_id) VALUES (?, ?)').bind(ownerId, friendId).run();
  });

  it('Fix 1: rooms accessCode rejects unknown rooms, cross-game codes, disabled private servers, and unauthorized private/friends games', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };
    const gAlpha = ((await (await app.request('/api/v1/games', {
      method: 'POST', headers, body: JSON.stringify({ title: 'Alpha World', slug: 'alpha-world', playability: 'public', allowPrivateServers: true })
    }, env)).json()) as { game: { id: string; slug: string } }).game;
    const gBeta = ((await (await app.request('/api/v1/games', {
      method: 'POST', headers, body: JSON.stringify({ title: 'Beta World', slug: 'beta-world', playability: 'public', allowPrivateServers: true })
    }, env)).json()) as { game: { id: string; slug: string } }).game;

    const srvRes = await app.request('/api/v1/teleport/reserve', {
      method: 'POST', headers, body: JSON.stringify({ gameId: gAlpha.id, name: 'VIP' })
    }, env);
    expect(srvRes.status).toBe(201);
    const { server } = (await srvRes.json()) as { server: { accessCode: string } };

    // Unknown room and cross-game mismatch must return 403
    expect((await app.request(`/api/v1/rooms/room_nonexistent/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket' } }, env)).status).toBe(403);
    expect((await app.request(`/api/v1/rooms/room_${gBeta.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket' } }, env)).status).toBe(403);

    // Public game with allowPrivateServers=true permits access
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket' } }, env)).status).toBe(200);

    // Friends playability allows friend and owner, rejects stranger and anon
    await app.request(`/api/v1/games/${gAlpha.id}`, { method: 'PATCH', headers, body: JSON.stringify({ playability: 'friends' }) }, env);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket' } }, env)).status).toBe(403);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${strangerToken}` } }, env)).status).toBe(403);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${friendToken}` } }, env)).status).toBe(200);

    // Private playability allows owner, rejects friend
    await app.request(`/api/v1/games/${gAlpha.id}`, { method: 'PATCH', headers, body: JSON.stringify({ playability: 'private' }) }, env);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${friendToken}` } }, env)).status).toBe(403);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${ownerToken}` } }, env)).status).toBe(200);

    // Disabled private servers rejects even owner on public or private game
    await app.request(`/api/v1/games/${gAlpha.id}`, { method: 'PATCH', headers, body: JSON.stringify({ playability: 'public', allowPrivateServers: false }) }, env);
    expect((await app.request(`/api/v1/rooms/room_${gAlpha.slug}/ws?accessCode=${server.accessCode}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${ownerToken}` } }, env)).status).toBe(403);
  });

  it('Fix 2: buildPublishMetadataPatch preserves existing maxPlayers, genre, and allowPrivateServers on partial republish', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };
    const created = await app.request('/api/v1/games', {
      method: 'POST', headers,
      body: JSON.stringify({ title: 'Horror Obby', playability: 'public', maxPlayers: 42, genre: 'Horror', allowPrivateServers: false })
    }, env);
    const { game } = (await created.json()) as { game: { id: string } };

    const pub1 = await app.request(`/api/v1/games/${game.id}/publish`, {
      method: 'POST', headers,
      body: JSON.stringify({
        versionNumber: '1.0.0',
        bundleUrl: 'https://assets-game.lenout.com/b1.json',
        manifestJson: '{"objects":[]}',
        playability: 'friends'
      })
    }, env);
    expect(pub1.status).toBe(200);
    const p1Game = ((await pub1.json()) as { game: { playability: string; maxPlayers: number; genre: string; allowPrivateServers: boolean } }).game;
    expect(p1Game).toMatchObject({ playability: 'friends', maxPlayers: 42, genre: 'Horror', allowPrivateServers: false });

    const pub2 = await app.request(`/api/v1/games/${game.id}/publish`, {
      method: 'POST', headers,
      body: JSON.stringify({
        versionNumber: '1.1.0',
        bundleUrl: 'https://assets-game.lenout.com/b2.json',
        manifestJson: JSON.stringify({ objects: [], experienceSettings: { gravity: 9.8 } })
      })
    }, env);
    expect(pub2.status).toBe(200);
    const p2Game = ((await pub2.json()) as { game: { playability: string; maxPlayers: number; genre: string; allowPrivateServers: boolean } }).game;
    expect(p2Game).toMatchObject({ playability: 'friends', maxPlayers: 42, genre: 'Horror', allowPrivateServers: false });
  });

  it('Fix 4: normalizeExperienceSettings rejects null, booleans, empty strings, and objects instead of coercing to 0', () => {
    const out = normalizeExperienceSettings({
      gravity: null,
      maxPlayers: undefined,
      walkSpeed: '',
      jumpPower: '   ',
      fallRespawnY: false,
      respawnTimeSec: [],
      paidAccessPrice: {}
    });
    expect(out.gravity).toBe(DEFAULT_EXPERIENCE_SETTINGS.gravity);
    expect(out.maxPlayers).toBe(DEFAULT_EXPERIENCE_SETTINGS.maxPlayers);
    expect(out.walkSpeed).toBe(DEFAULT_EXPERIENCE_SETTINGS.walkSpeed);
    expect(out.jumpPower).toBe(DEFAULT_EXPERIENCE_SETTINGS.jumpPower);
    expect(out.fallRespawnY).toBe(DEFAULT_EXPERIENCE_SETTINGS.fallRespawnY);
    expect(out.respawnTimeSec).toBe(DEFAULT_EXPERIENCE_SETTINGS.respawnTimeSec);
    expect(out.paidAccessPrice).toBe(DEFAULT_EXPERIENCE_SETTINGS.paidAccessPrice);

    expect(normalizeExperienceSettings({ respawnTimeSec: 0, gravity: '9.8' })).toMatchObject({
      respawnTimeSec: 0,
      gravity: 9.8
    });
  });

  it('Fix 5: malformed JSON and non-object JSON bodies return 400 across POST /games, /:id/publish, and /drafts', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };
    const created = await app.request('/api/v1/games', { method: 'POST', headers, body: JSON.stringify({ title: 'Valid Game' }) }, env);
    const { game } = (await created.json()) as { game: { id: string } };

    for (const rawBody of ['{bad', '[]', 'null', '123']) {
      const rGames = await app.request('/api/v1/games', { method: 'POST', headers, body: rawBody }, env);
      expect(rGames.status).toBe(400);
      expect(await rGames.json()).toEqual({ error: 'Invalid JSON body' });

      const rPub = await app.request(`/api/v1/games/${game.id}/publish`, { method: 'POST', headers, body: rawBody }, env);
      expect(rPub.status).toBe(400);
      expect(await rPub.json()).toEqual({ error: 'Invalid JSON body' });

      const rDraft = await app.request('/api/v1/games/drafts', { method: 'POST', headers, body: rawBody }, env);
      expect(rDraft.status).toBe(400);
      expect(await rDraft.json()).toEqual({ error: 'Invalid JSON body' });
    }
  });
});
