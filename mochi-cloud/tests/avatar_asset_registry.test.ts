// Wearable asset registry, batch descriptors and server-authoritative appearance.
// Runs against the real migration chain in in-memory SQLite.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import type { MochiEnv } from '../src/types/env';

const SECRET = 'avatar-registry-test-secret-32-bytes';
const USER = {
  id: 'usr_test_player_002',
  username: 'testplayer',
  email: 'testplayer@game.lenout.com',
  role: 'creator'
};

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ASSETS: {} as R2Bucket,
    GAME_ROOM: {} as DurableObjectNamespace,
    ENVIRONMENT: 'test',
    ALLOWED_ORIGINS: 'https://tonnam.online',
    API_HOSTNAME: 'api.tonnam.online',
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
    JWT_SECRET: SECRET
  } as MochiEnv;
}

async function request(env: MochiEnv, path: string, token?: string, body?: unknown) {
  return app.request(
    path,
    {
      method: body === undefined ? 'GET' : 'PUT',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    },
    env
  );
}

const ASSET = 'asset_prim_crown';
const ASSET_NOW = '2026-12-18T00:00:00.000Z';

/** Registers one primitive hat in the registry; the platform ships none. */
async function registerPrimitiveHat(db: D1Database): Promise<string> {
  await db.prepare(
    `INSERT INTO avatar_assets (asset_id, slot, kind, display_name, render_type, primitive_style, color, status, created_at, updated_at)
     VALUES (?, 'hat', 'hat', 'Test Crown', 'primitive', 'crown', '#fbbf24', 'active', ?, ?)`
  ).bind(ASSET, ASSET_NOW, ASSET_NOW).run();
  return ASSET;
}

describe('avatar asset registry and appearance manifest', () => {
  it('adds appearance identity columns and keeps the registry free of mock rows', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const rows = await db.prepare('SELECT * FROM avatar_assets').all<{ asset_id: string }>();
      expect(rows.results).toHaveLength(0);
      const identity = await db
        .prepare('SELECT rig_id, appearance_version FROM user_avatars WHERE user_id = ?')
        .bind(USER.id)
        .first<{ rig_id: string; appearance_version: number }>();
      expect(identity?.rig_id).toBe('r6');
      expect(identity?.appearance_version).toBe(1);
    } finally {
      close();
    }
  });

  it('resolves a batch of ids without leaking a URL for primitives', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await registerPrimitiveHat(db);
      const res = await request(env, `/api/v1/avatars/assets/resolve?ids=${ASSET},unknown_id`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        descriptors: Array<{
          assetId: string;
          name: string | null;
          status: string;
          versionHash: string | null;
          render: { type: string; style?: string } | null;
          reason: string | null;
        }>;
      };
      expect(body.descriptors).toHaveLength(2);
      expect(body.descriptors[0].render).toEqual({ type: 'primitive', style: 'crown', color: '#fbbf24' });
      expect(body.descriptors[0].versionHash).toBe('primitive');
      expect(body.descriptors[0].name).toBe('Test Crown');
      expect(body.descriptors[1].status).toBe('unknown');
      expect(body.descriptors[1].name).toBeNull();
      expect(res.headers.get('cache-control')).toContain('max-age');
      const tooMany = await request(env, `/api/v1/avatars/assets/resolve?ids=${Array.from({ length: 33 }, (_, i) => `x${i}`).join(',')}`);
      expect(tooMany.status).toBe(400);
    } finally {
      close();
    }
  });

  it('equips a registry asset and publishes a versioned manifest', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      const token = await signToken(USER, SECRET);
      const assetId = await registerPrimitiveHat(db);
      const before = await request(env, `/api/v1/avatars/${USER.id}/appearance`);
      const beforeJson = (await before.json()) as { rigId: string; appearanceVersion: number; layers: Record<string, string | null> };
      expect(beforeJson.rigId).toBe('r6');
      expect(beforeJson.layers.hat).toBeNull();

      const put = await request(env, '/api/v1/avatars/me', token, { hatId: assetId });
      expect(put.status).toBe(200);

      const after = await request(env, `/api/v1/avatars/${USER.id}/appearance`);
      const afterJson = (await after.json()) as { appearanceVersion: number; layers: Record<string, string | null> };
      expect(afterJson.layers.hat).toBe(assetId);
      expect(afterJson.appearanceVersion).toBe(beforeJson.appearanceVersion + 1);
    } finally {
      close();
    }
  });

  it('drops a delisted layer from the manifest when the viewer does not own it', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      const token = await signToken(USER, SECRET);
      const assetId = await registerPrimitiveHat(db);
      expect((await request(env, '/api/v1/avatars/me', token, { hatId: assetId })).status).toBe(200);
      await db.prepare("UPDATE avatar_assets SET status = 'delisted' WHERE asset_id = ?")
        .bind(assetId).run();

      const appearance = await request(env, `/api/v1/avatars/${USER.id}/appearance`);
      const manifest = (await appearance.json()) as { layers: Record<string, string | null> };
      expect(manifest.layers.hat).toBeNull();

      const resolve = await request(env, `/api/v1/avatars/assets/resolve?ids=${assetId}`);
      const body = (await resolve.json()) as { descriptors: Array<{ status: string; render: unknown }> };
      expect(body.descriptors[0].status).toBe('delisted');
      expect(body.descriptors[0].render).toBeNull();
    } finally {
      close();
    }
  });

  it('creates a standing read grant when a backed wearable is purchased', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const fileId = 'file_ugc_hat_1';
      const accessId = 'acc_0123456789abcdef0123';
      const itemId = 'ugc_hat_grant_test';
      const now = '2026-12-17T00:00:00.000Z';
      await db.prepare(
        `INSERT INTO asset_files (id, owner_id, name, kind, object_key, hash, size_bytes, content_type, visibility, created_at, updated_at)
         VALUES (?, ?, ?, 'model', ?, 'sha256:test', 1024, 'model/gltf-binary', 'private', ?, ?)`
      ).bind(fileId, USER.id, 'Test hat', `${fileId}.glb`, now, now).run();
      await db.prepare(
        `INSERT INTO asset_access_keys (access_id, file_id, owner_id, status, created_at)
         VALUES (?, ?, ?, 'ready', ?)`
      ).bind(accessId, fileId, USER.id, now).run();
      await db.prepare(
        `INSERT INTO avatar_assets (asset_id, access_id, slot, kind, display_name, render_type, bounds_json, status, created_at, updated_at)
         VALUES (?, ?, 'hat', 'hat', 'Test hat', 'glb', '[1,1,1]', 'active', ?, ?)`
      ).bind(itemId, accessId, now, now).run();
      await db.prepare(
        `INSERT INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
         VALUES (?, ?, 'hat', 'Test hat', NULL, 0, 'approved', ?, NULL, 0, ?, ?)`
      ).bind(itemId, USER.id, accessId, now, now).run();

      const buyerToken = await signToken(
        { id: 'usr_admin_master_001', username: 'admin', email: 'admin@game.lenout.com', role: 'admin' },
        SECRET
      );
      const buy = await app.request(
        `/api/v1/shop/items/${itemId}/buy`,
        { method: 'POST', headers: { Authorization: `Bearer ${buyerToken}` } },
        makeEnv(db)
      );
      expect(buy.status).toBe(200);

      const grants = await db.prepare(
        "SELECT * FROM asset_access_grants WHERE file_id = ? AND grantee_id = ? AND label = ?"
      ).bind(fileId, 'usr_admin_master_001', `wearable:${itemId}`).all<{ id: string }>();
      expect(grants.results).toHaveLength(1);
    } finally {
      close();
    }
  });

  it('rejects an equip when the registry row is blocked', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      const token = await signToken(USER, SECRET);
      const assetId = await registerPrimitiveHat(db);
      await db.prepare("UPDATE avatar_assets SET status = 'blocked' WHERE asset_id = ?")
        .bind(assetId).run();
      const res = await request(env, '/api/v1/avatars/me', token, { hatId: assetId });
      expect(res.status).toBe(400);
    } finally {
      close();
    }
  });
});
