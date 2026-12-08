// M39 Integration Tests (real SQLite D1 migrations 0001..0031):
// LAN CORS, custom profile photo upload/clear, multi-device account sessions & revoke, and Community Group Studio.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../src/index';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';

function createMemoryR2(): R2Bucket {
  const store = new Map<string, Uint8Array>();
  return {
    async put(key: string, value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob | null) {
      if (value instanceof Uint8Array) store.set(key, value);
      else if (value instanceof ArrayBuffer) store.set(key, new Uint8Array(value));
      else if (typeof value === 'string') store.set(key, new TextEncoder().encode(value));
      else store.set(key, new Uint8Array([1, 2, 3]));
      return { key } as R2Object;
    },
    async get(key: string) {
      const data = store.get(key);
      if (!data) return null;
      return {
        body: new ReadableStream({
          start(c) {
            c.enqueue(data);
            c.close();
          }
        }),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
      } as unknown as R2ObjectBody;
    }
  } as unknown as R2Bucket;
}

async function registerUser(env: MochiEnv, username: string, email: string) {
  const regRes = await app.request('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password: 'Password123!', displayName: username, instant: true })
  }, env);
  expect(regRes.status).toBe(201);
  return (await regRes.json()) as { token: string; user: { id: string; username: string; avatarUrl?: string | null } };
}

describe('M39 Profile Photos, Multi-Session Accounts, LAN CORS & Group Studio', () => {
  let env: MochiEnv;
  let closeDb: () => void;

  beforeEach(() => {
    const { db, close } = createMigratedSqliteD1();
    closeDb = close;
    env = {
      DB: db,
      ASSETS: createMemoryR2(),
      GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://game.lenout.com,http://localhost:5174,local-lan',
      API_HOSTNAME: 'api-game.lenout.com',
      PUBLIC_ASSETS_URL: 'https://assets-game.lenout.com',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };
  });

  afterEach(() => {
    closeDb();
  });

  it('allows private LAN dev origins only when local-lan is configured', async () => {
    const allowedLan = await app.request('/api/v1/health', {
      headers: { Origin: 'http://10.80.136.232:5174' }
    }, env);
    expect(allowedLan.headers.get('Access-Control-Allow-Origin')).toBe('http://10.80.136.232:5174');

    const badPort = await app.request('/api/v1/health', {
      headers: { Origin: 'http://10.80.136.232:8080' }
    }, env);
    expect(badPort.headers.get('Access-Control-Allow-Origin')).not.toBe('http://10.80.136.232:8080');

    const strictEnv = { ...env, ALLOWED_ORIGINS: 'https://game.lenout.com' };
    const strictLan = await app.request('/api/v1/health', {
      headers: { Origin: 'http://10.80.136.232:5174' }
    }, strictEnv);
    expect(strictLan.headers.get('Access-Control-Allow-Origin')).not.toBe('http://10.80.136.232:5174');
  });

  it('uploads PNG profile photo (JSON & multipart) and clears back to 3D avatar fallback', async () => {
    const alice = await registerUser(env, 'alice_m39', 'alice@m39.dev');
    const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const uploadRes = await app.request('/api/v1/auth/avatar-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ avatarUrl: tinyPngDataUrl })
    }, env);
    expect(uploadRes.status).toBe(200);
    const uploaded = (await uploadRes.json()) as { avatarUrl: string; user: { avatarUrl: string | null } };
    expect(uploaded.avatarUrl).toContain('https://assets-game.lenout.com/avatars/');

    const form = new FormData();
    form.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'avatar.png', { type: 'image/png' }));
    const mpRes = await app.request('/api/v1/auth/avatar-photo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: form
    }, env);
    expect(mpRes.status).toBe(200);

    const meRes = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${alice.token}` }
    }, env);
    const meJson = (await meRes.json()) as { user: { avatarUrl: string | null } };
    expect(meJson.user.avatarUrl).toContain('https://assets-game.lenout.com/avatars/');

    const clearRes = await app.request('/api/v1/auth/avatar-photo', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${alice.token}` }
    }, env);
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as { avatarUrl: string | null; user: { avatarUrl: string | null } };
    expect(cleared.avatarUrl).toBeNull();
    expect(cleared.user.avatarUrl).toBeNull();
  });

  it('tracks concurrent devices signed into the same account and revokes JWT immediately', async () => {
    await registerUser(env, 'multi_dev', 'multi@m39.dev');

    const loginPlayer = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
        'CF-Connecting-IP': '10.80.136.5'
      },
      body: JSON.stringify({ email: 'multi@m39.dev', password: 'Password123!', surface: 'player' })
    }, env);
    expect(loginPlayer.status).toBe(200);
    const s1 = (await loginPlayer.json()) as { token: string; sessionId: string };

    const loginStudio = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Electron/33.0',
        'CF-Connecting-IP': '203.0.113.42'
      },
      body: JSON.stringify({ email: 'multi@m39.dev', password: 'Password123!', surface: 'studio' })
    }, env);
    expect(loginStudio.status).toBe(200);
    const s2 = (await loginStudio.json()) as { token: string; sessionId: string };
    expect(s1.sessionId).not.toBe(s2.sessionId);

    const listRes = await app.request('/api/v1/auth/sessions', {
      headers: { Authorization: `Bearer ${s2.token}` }
    }, env);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      sessions: Array<{ id: string; surface: string; isCurrent: boolean; online: boolean; ipHint: string }>;
    };
    expect(listJson.sessions.length).toBeGreaterThanOrEqual(2);
    const currentStudio = listJson.sessions.find((s) => s.id === s2.sessionId);
    const otherPlayer = listJson.sessions.find((s) => s.id === s1.sessionId);
    expect(currentStudio?.isCurrent).toBe(true);
    expect(currentStudio?.surface).toBe('studio');
    expect(otherPlayer?.isCurrent).toBe(false);
    expect(otherPlayer?.ipHint).toBe('10.80.136.*');

    const revokeRes = await app.request(`/api/v1/auth/sessions/${s1.sessionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${s2.token}` }
    }, env);
    expect(revokeRes.status).toBe(200);

    const revokedMe = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${s1.token}` }
    }, env);
    expect(revokedMe.status).toBe(401);

    const activeMe = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${s2.token}` }
    }, env);
    expect(activeMe.status).toBe(200);
  });

  it('supports Community Group Studio projects, developer roles, Team Create, and group game publishing', async () => {
    const alice = await registerUser(env, 'g_owner', 'owner@m39.dev');
    const bob = await registerUser(env, 'g_dev', 'dev@m39.dev');
    const charlie = await registerUser(env, 'g_member', 'member@m39.dev');

    const createGroup = await app.request('/api/v1/social/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ name: 'Bangkok Builders', description: 'Co-op 3D studio', category: 'Developers', iconColor: '#4f7cff' })
    }, env);
    expect(createGroup.status).toBe(201);
    const groupData = (await createGroup.json()) as { group: { id: string } };
    const groupId = groupData.group.id;

    await app.request(`/api/v1/social/groups/${groupId}/toggle`, {
      method: 'POST', headers: { Authorization: `Bearer ${bob.token}` }
    }, env);
    await app.request(`/api/v1/social/groups/${groupId}/toggle`, {
      method: 'POST', headers: { Authorization: `Bearer ${charlie.token}` }
    }, env);

    const promoteRes = await app.request(`/api/v1/social/groups/${groupId}/members/${bob.user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ role: 'developer' })
    }, env);
    expect(promoteRes.status).toBe(200);

    const createProj = await app.request(`/api/v1/social/groups/${groupId}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ title: 'Neon Obby Co-op', manifestJson: JSON.stringify({ objects: [], scriptCode: 'print("hi")' }) })
    }, env);
    expect(createProj.status).toBe(201);
    const projJson = (await createProj.json()) as { draft: { id: string; groupId: string } };
    expect(projJson.draft.groupId).toBe(groupId);

    const bobTeamState = await app.request(`/api/v1/games/drafts/${projJson.draft.id}/team`, {
      headers: { Authorization: `Bearer ${bob.token}` }
    }, env);
    expect(bobTeamState.status).toBe(200);
    const teamJson = (await bobTeamState.json()) as { team: { enabled: boolean; role: string } };
    expect(teamJson.team.enabled).toBe(true);
    expect(teamJson.team.role).toBe('editor');

    const bobSave = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ id: projJson.draft.id, title: 'Neon Obby Co-op v2', manifestJson: JSON.stringify({ objects: [{ id: 'p1' }] }) })
    }, env);
    expect(bobSave.status).toBe(200);

    const charlieDenied = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${charlie.token}` },
      body: JSON.stringify({ id: projJson.draft.id, title: 'Hacked', manifestJson: '{}' })
    }, env);
    expect(charlieDenied.status).toBe(403);

    const bobPublish = await app.request('/api/v1/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({
        title: 'Neon Obby Co-op',
        description: 'Built by Bangkok Builders',
        genre: 'Obby',
        groupId,
        manifestJson: JSON.stringify({ objects: [{ id: 'p1' }] })
      })
    }, env);
    expect(bobPublish.status).toBe(201);
    const pubJson = (await bobPublish.json()) as { game: { id: string; groupId?: string; groupName?: string } };
    expect(pubJson.game.groupId).toBe(groupId);
    expect(pubJson.game.groupName).toBe('Bangkok Builders');

    const publishVersion = await app.request(`/api/v1/games/${pubJson.game.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({
        versionNumber: '1.0.0',
        bundleUrl: 'https://assets-game.lenout.com/games/coop/v1.json',
        manifestJson: JSON.stringify({ objects: [{ id: 'p1' }], scriptCode: 'print("ok")' }),
        draftId: projJson.draft.id
      })
    }, env);
    expect(publishVersion.status).toBe(200);

    const detailRes = await app.request(`/api/v1/social/groups/${groupId}`, {
      headers: { Authorization: `Bearer ${bob.token}` }
    }, env);
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      group: {
        myRole: string;
        members: Array<{ userId: string; role: string }>;
        projects: Array<{ id: string; groupId: string }>;
        games: Array<{ id: string; title: string }>;
      };
    };
    expect(detail.group.myRole).toBe('developer');
    expect(detail.group.members.length).toBe(3);
    expect(detail.group.projects.some((d) => d.id === projJson.draft.id)).toBe(true);
    expect(detail.group.games.some((g) => g.title === 'Neon Obby Co-op')).toBe(true);
  });
});
