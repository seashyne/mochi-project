// Named DataStore REST API tests (owner-only management) and room bootstrap
// preload: DataStores must be loaded before top-level server script code runs.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { ServerLuaRuntime } from '../src/services/serverLua';
import {
  createRoomPlatformHost,
  prepareGameRoomState,
  type RoomPlatformBridge
} from '../src/do/roomPlatformBridge';
import { getDataStoreEntry } from '../src/services/dataStoreAdminDb';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import type { MochiEnv } from '../src/types/env';

const SECRET = 'test-secret-key-32-bytes-minimum-length';

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ASSETS: {} as R2Bucket,
    GAME_ROOM: {} as DurableObjectNamespace,
    ALLOWED_ORIGINS: 'https://tonnam.online',
    API_HOSTNAME: 'api.tonnam.online',
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
    JWT_SECRET: SECRET
  } as MochiEnv;
}

async function seedGame(db: D1Database): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (id, username, email, password_hash, role, created_at, updated_at)
       VALUES ('u1', 'alice', 'alice@mochi.local', 'hash', 'creator', '2026-01-01', '2026-01-01')`
    )
    .run();
  await db
    .prepare(
      `INSERT INTO users (id, username, email, password_hash, role, created_at, updated_at)
       VALUES ('u2', 'bob', 'bob@mochi.local', 'hash', 'user', '2026-01-01', '2026-01-01')`
    )
    .run();
  await db
    .prepare(
      `INSERT INTO games (id, slug, title, description, creator_id, status, created_at, updated_at)
       VALUES ('g1', 'neon-obby', 'Neon Obby', 'Run', 'u1', 'published', '2026-01-01', '2026-01-01')`
    )
    .run();
}

describe('Named DataStore REST API and room preload', () => {
  it('serves creator DataStore management over REST with owner-only access', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await seedGame(db);
      const env = makeEnv(db);
      const owner = await signToken({ id: 'u1', username: 'alice', email: 'alice@mochi.local', role: 'creator' }, SECRET);
      const stranger = await signToken({ id: 'u2', username: 'bob', email: 'bob@mochi.local', role: 'user' }, SECRET);

      const putRes = await app.request(
        '/api/v1/stores/g1/data/PlayerData/coins_u1',
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${owner}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: { coins: 12 } })
        },
        env
      );
      expect(putRes.status).toBe(200);
      const putJson = (await putRes.json()) as { entry: { key: string; value: { coins: number }; version: number } };
      expect(putJson.entry).toMatchObject({ key: 'coins_u1', value: { coins: 12 }, version: 1 });

      const scopedPut = await app.request(
        '/api/v1/stores/g1/data/PlayerData/coins_u1',
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${owner}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: 30, scope: 'season2' })
        },
        env
      );
      expect(scopedPut.status).toBe(200);

      const listRes = await app.request(
        '/api/v1/stores/g1/data/PlayerData',
        { headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      const listJson = (await listRes.json()) as { entries: Array<{ key: string; value: unknown; version: number }> };
      expect(listJson.entries).toHaveLength(1);
      expect(listJson.entries[0]).toMatchObject({ key: 'coins_u1', value: { coins: 12 }, version: 1 });

      const scopedRes = await app.request(
        '/api/v1/stores/g1/data/PlayerData?scope=season2',
        { headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      const scopedJson = (await scopedRes.json()) as { entries: Array<{ value: unknown }> };
      expect(scopedJson.entries[0].value).toBe(30);

      const storesRes = await app.request(
        '/api/v1/stores/g1/data',
        { headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      const storesJson = (await storesRes.json()) as { stores: Array<{ storeName: string; scope: string }> };
      expect(storesJson.stores.map((store) => `${store.storeName}/${store.scope}`)).toEqual([
        'PlayerData/',
        'PlayerData/season2'
      ]);

      const versionsRes = await app.request(
        '/api/v1/stores/g1/data/PlayerData/coins_u1/versions',
        { headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      const versionsJson = (await versionsRes.json()) as { versions: Array<{ version: number; deleted: boolean }> };
      expect(versionsJson.versions).toHaveLength(1);
      expect(versionsJson.versions[0]).toMatchObject({ version: 1, deleted: false });

      const deleteRes = await app.request(
        '/api/v1/stores/g1/data/PlayerData/coins_u1',
        { method: 'DELETE', headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      expect(await deleteRes.json()).toMatchObject({ success: true, removed: true });

      const forbidden = await app.request(
        '/api/v1/stores/g1/data',
        { headers: { Authorization: `Bearer ${stranger}` } },
        env
      );
      expect(forbidden.status).toBe(403);
      const unauthorized = await app.request('/api/v1/stores/g1/data', {}, env);
      expect(unauthorized.status).toBe(401);
      const badKey = await app.request(
        '/api/v1/stores/g1/data/PlayerData/bad%20key',
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${owner}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: 1 })
        },
        env
      );
      expect(badKey.status).toBe(400);
      const missingGame = await app.request(
        '/api/v1/stores/missing/data',
        { headers: { Authorization: `Bearer ${owner}` } },
        env
      );
      expect(missingGame.status).toBe(404);
    } finally {
      close();
    }
  });

  it('preloads DataStores before top-level server script code runs', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await seedGame(db);
      const script = [
        'local store = game:GetService("DataStoreService"):GetDataStore("TopLevel")',
        'store:SetAsync("booted", true)',
        'state.set("saw", store:GetAsync("booted"))'
      ].join('\n');
      const manifest = JSON.stringify({
        serverScripts: [{ id: 's1', name: 'main', enabled: true, code: script }],
        remoteEvents: []
      });
      await db
        .prepare(
          `INSERT INTO game_versions (id, game_id, version_number, bundle_url, manifest_json, published_at, created_at)
           VALUES ('v1', 'g1', '1.0.0', 'bundle.js', ?, '2026-01-01', '2026-01-01')`
        )
        .bind(manifest)
        .run();
      await db.prepare(`UPDATE games SET current_version_id = 'v1' WHERE id = 'g1'`).run();

      const pending: Promise<void>[] = [];
      const fakeState = {
        storage: {
          get: async () => null,
          put: async () => {},
          setAlarm: () => {}
        },
        waitUntil: (task: Promise<void>) => {
          pending.push(task);
        }
      } as unknown as DurableObjectState;

      let platformRef: RoomPlatformBridge | null = null;
      const runtime = new ServerLuaRuntime({ platform: createRoomPlatformHost(() => platformRef, () => {}) });
      const result = await prepareGameRoomState(
        makeEnv(db),
        fakeState,
        runtime,
        'g1',
        0,
        [],
        null,
        (_playerData, platform) => {
          platformRef = platform;
        }
      );
      expect(result.scriptLoaded).toBe(true);
      expect(runtime.getState('saw')).toBe(true);
      await result.platform.flushDataStores();
      await Promise.all(pending);
      expect(await getDataStoreEntry(db, 'g1', 'TopLevel', '', 'booted')).toMatchObject({ value: true, version: 1 });
    } finally {
      close();
    }
  });
});
