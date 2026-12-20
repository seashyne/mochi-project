// Creator clothing uploads: painted PNGs on the Mochi clothing template.
// Runs against the real migration chain in in-memory SQLite.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { inspectPng } from '../src/routes/clothing';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { encodePng, BLUE, SKIN } from './pngFixture';
import type { MochiEnv } from '../src/types/env';

const SECRET = 'clothing-upload-test-secret-32-bytes';
const USER = {
  id: 'usr_test_clothing_001',
  username: 'painter',
  email: 'painter@game.lenout.com',
  role: 'creator'
};
const PNG = 'image/png';

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}

/** A complete, decodable PNG: the content scan reads real pixels. */
function paintedPng(width: number, height: number, pixel = BLUE): Uint8Array {
  return encodePng({ width, height, pixel: () => pixel });
}

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ASSETS: { put: async () => ({ key: 'stored', size: 33 }) } as unknown as R2Bucket,
    GAME_ROOM: {} as DurableObjectNamespace,
    ENVIRONMENT: 'test',
    ALLOWED_ORIGINS: 'https://tonnam.online',
    API_HOSTNAME: 'api.tonnam.online',
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
    JWT_SECRET: SECRET
  } as MochiEnv;
}

async function call(
  env: MochiEnv,
  path: string,
  init: { token?: string; body?: ArrayBuffer | string | Uint8Array; contentType?: string; method?: string } = {}
) {
  const body = init.body instanceof Uint8Array
    ? init.body.buffer.slice(init.body.byteOffset, init.body.byteOffset + init.body.byteLength) as ArrayBuffer
    : init.body;
  return app.request(
    path,
    {
      method: init.method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...(init.contentType ? { 'Content-Type': init.contentType } : {}),
        'X-Requested-With': 'mochi'
      },
      ...(body === undefined ? {} : { body })
    },
    env
  );
}

const SHIRT_QUERY = '/api/v1/avatars/clothing?slot=shirt&name=Sunny%20Shirt&price=0';

async function seedUser(db: D1Database): Promise<void> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO users (id, username, email, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, 'test-hash', 'creator', ?, ?)`
  ).bind(USER.id, USER.username, USER.email, now, now).run();
}

describe('creator clothing uploads', () => {
  it('reads width and height from a PNG header only', () => {
    expect(inspectPng(pngHeader(1024, 1024))).toEqual({ width: 1024, height: 1024 });
    expect(inspectPng(new Uint8Array(40))).toBeNull();
    const truncated = pngHeader(1024, 1024).slice(0, 20);
    expect(inspectPng(truncated)).toBeNull();
  });

  it('publishes a painted shirt as a versioned texture wearable the creator can wear', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      const res = await call(env, SHIRT_QUERY, { token, body: paintedPng(1024, 1024), contentType: PNG });
      expect(res.status).toBe(201);
      const published = (await res.json()) as { assetId: string; item: { slot: string; price: number }; scan: { verdict: string } };
      expect(published.scan.verdict).toBe('clean');
      expect(published.assetId).toMatch(/^ugc_shirt_/);
      expect(published.item.slot).toBe('shirt');

      const row = await db.prepare('SELECT * FROM avatar_assets WHERE asset_id = ?').bind(published.assetId)
        .first<{ render_type: string; access_id: string | null; slot: string }>();
      expect(row?.render_type).toBe('texture');
      expect(row?.access_id).toMatch(/^acc_/);
      const version = await db.prepare('SELECT COUNT(*) AS n FROM asset_versions').first<{ n: number }>();
      expect(version?.n).toBeGreaterThanOrEqual(1);

      const resolve = await call(env, `/api/v1/avatars/assets/resolve?ids=${published.assetId}`);
      const body = (await resolve.json()) as { descriptors: Array<{ status: string; render: { type: string; url: string } | null }> };
      expect(body.descriptors[0].status).toBe('active');
      expect(body.descriptors[0].render?.type).toBe('texture');
      expect(body.descriptors[0].render?.url).toContain('/api/v1/assets/file/assets/sha256/');

      const worn = await call(env, '/api/v1/avatars/me', { token, body: JSON.stringify({ shirtId: published.assetId }), contentType: 'application/json', method: 'PUT' });
      expect(worn.status).toBe(200);
      const avatar = (await worn.json()) as { avatar: { shirtId: string } };
      expect(avatar.avatar.shirtId).toBe(published.assetId);

      const catalog = await call(env, '/api/v1/avatars/catalog');
      const items = (await catalog.json()) as { items: Array<{ id: string; style: string }> };
      expect(items.items.find((item) => item.id === published.assetId)?.style).toBe('texture');
    } finally {
      close();
    }
  });

  it('rejects images that are not square 1024x1024 PNGs before storing anything', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      const token = await signToken(USER, SECRET);
      const wrongSize = await call(env, SHIRT_QUERY, { token, body: pngHeader(2048, 1024), contentType: PNG });
      expect(wrongSize.status).toBe(400);
      const notPng = await call(env, SHIRT_QUERY, { token, body: new TextEncoder().encode('hello'), contentType: PNG });
      expect(notPng.status).toBe(400);
      const wrongType = await call(env, SHIRT_QUERY, { token, body: pngHeader(1024, 1024), contentType: 'image/jpeg' });
      expect(wrongType.status).toBe(415);
      const badSlot = await call(env, '/api/v1/avatars/clothing?slot=hat&name=Hat', { token, body: pngHeader(1024, 1024), contentType: PNG });
      expect(badSlot.status).toBe(400);
      const anonymous = await call(env, SHIRT_QUERY, { body: pngHeader(1024, 1024), contentType: PNG });
      expect(anonymous.status).toBe(401);
      const rows = await db.prepare("SELECT COUNT(*) AS n FROM avatar_assets WHERE render_type = 'texture'").first<{ n: number }>();
      expect(rows?.n).toBe(0);
    } finally {
      close();
    }
  });

  it('refuses a header-only PNG that carries no pixel data', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      const res = await call(env, SHIRT_QUERY, { token, body: pngHeader(1024, 1024), contentType: PNG });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code: string }).code).toBe('not-png');
    } finally {
      close();
    }
  });

  it('holds skin-toned artwork off sale and queues it for a moderator', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      const res = await call(env, SHIRT_QUERY, { token, body: paintedPng(1024, 1024, SKIN), contentType: PNG });
      expect(res.status).toBe(201);
      const published = (await res.json()) as { assetId: string; scan: { verdict: string; code: string } };
      expect(published.scan).toMatchObject({ verdict: 'flagged', code: 'skin-coverage' });

      const asset = await db.prepare('SELECT status, audit_json FROM avatar_assets WHERE asset_id = ?')
        .bind(published.assetId).first<{ status: string; audit_json: string }>();
      expect(asset?.status).toBe('delisted');
      expect(JSON.parse(asset?.audit_json ?? '{}').scan.verdict).toBe('flagged');

      const queued = await db.prepare("SELECT reporter_username, category FROM player_reports WHERE target_user_id = ?")
        .bind(published.assetId).first<{ reporter_username: string; category: string }>();
      expect(queued?.reporter_username).toBe('content-scan');
      const audit = await db.prepare("SELECT action FROM audit_logs WHERE target_id = ? AND action = 'avatar_asset.scan_flagged'")
        .bind(published.assetId).first<{ action: string }>();
      expect(audit?.action).toBe('avatar_asset.scan_flagged');

      // Off sale for everyone else, still wearable by its creator.
      const catalog = await call(env, '/api/v1/avatars/catalog');
      const items = (await catalog.json()) as { items: Array<{ id: string }> };
      expect(items.items.some((item) => item.id === published.assetId)).toBe(false);
      const worn = await call(env, '/api/v1/avatars/me', {
        token, body: JSON.stringify({ shirtId: published.assetId }), contentType: 'application/json', method: 'PUT'
      });
      expect(worn.status).toBe(200);
    } finally {
      close();
    }
  });

  it('refuses to re-upload artwork an admin already blocked', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      const bytes = paintedPng(1024, 1024);
      const first = await call(env, SHIRT_QUERY, { token, body: bytes, contentType: PNG });
      const published = (await first.json()) as { assetId: string };
      await db.prepare("UPDATE avatar_assets SET status = 'blocked' WHERE asset_id = ?").bind(published.assetId).run();

      const again = await call(env, '/api/v1/avatars/clothing?slot=pants&name=Copy&price=0', { token, body: bytes, contentType: PNG });
      expect(again.status).toBe(400);
      expect(((await again.json()) as { code: string }).code).toBe('blocked-artwork');
    } finally {
      close();
    }
  });

  it('keeps the registry free of mock rows and its indexes after the texture render type is added', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const rows = await db.prepare('SELECT COUNT(*) AS n FROM avatar_assets').first<{ n: number }>();
      expect(rows?.n).toBe(0);
      const indexes = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'avatar_assets'").all<{ name: string }>();
      expect(indexes.results.map((row) => row.name)).toEqual(expect.arrayContaining(['idx_avatar_assets_slot_status', 'idx_avatar_assets_access']));
    } finally {
      close();
    }
  });
});
