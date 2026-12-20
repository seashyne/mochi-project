// Face/head decals: publish through the real clothing route, equip, and resolve
// in the appearance manifest. Real SQLite migrations.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { encodePng, SKIN } from './pngFixture';

const SECRET = 'head-decal-test-secret-32-bytes';
const USER = { id: 'usr_decal_creator', username: 'facepaint', email: 'facepaint@mochi.test', role: 'creator' };
const NOW = '2026-12-19T00:00:00.000Z';

async function setup() {
  const { db, close } = createMigratedSqliteD1();
  await db.prepare(
    `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
     VALUES (?, 9501, ?, ?, 'x', ?, 'creator', 1, 500, 0, ?, ?)`
  ).bind(USER.id, USER.username, USER.email, USER.username, NOW, NOW).run();
  const env = {
    DB: db,
    ASSETS: { put: async () => ({ key: 'stored', size: 1 }) } as unknown as R2Bucket,
    JWT_SECRET: SECRET,
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online'
  } as MochiEnv;
  return { db, close, env, token: await signToken(USER, SECRET) };
}

function publish(env: MochiEnv, token: string, body: Uint8Array) {
  return app.request('/api/v1/avatars/clothing?slot=headDecal&name=Painted%20Face&price=0', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer
  }, env);
}

describe('head decals', () => {
  it('publishes a flesh-toned face decal without the garment nudity hold', async () => {
    const fx = await setup();
    try {
      const png = encodePng({ width: 1024, height: 1024, pixel: () => SKIN });
      const res = await publish(fx.env, fx.token, png);
      expect(res.status).toBe(201);
      const body = (await res.json()) as { assetId: string; scan: { verdict: string } };
      expect(body.assetId).toMatch(/^ugc_headDecal_/);
      expect(body.scan.verdict).toBe('clean');
      const row = await fx.db.prepare('SELECT slot, status, render_type FROM avatar_assets WHERE asset_id = ?')
        .bind(body.assetId).first<{ slot: string; status: string; render_type: string }>();
      expect(row).toMatchObject({ slot: 'headDecal', status: 'active', render_type: 'texture' });
    } finally {
      fx.close();
    }
  });

  it('equips the decal and exposes it in the appearance manifest', async () => {
    const fx = await setup();
    try {
      const published = (await (await publish(fx.env, fx.token, encodePng({
        width: 1024, height: 1024, pixel: () => SKIN
      }))).json()) as { assetId: string };
      const equipped = await app.request('/api/v1/avatars/me', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${fx.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ headDecalId: published.assetId })
      }, fx.env);
      expect(equipped.status).toBe(200);
      const avatar = (await equipped.json()) as { avatar: { headDecalId: string } };
      expect(avatar.avatar.headDecalId).toBe(published.assetId);
      const manifest = await app.request(`/api/v1/avatars/${USER.id}/appearance`, {}, fx.env);
      const json = (await manifest.json()) as { layers: Record<string, string | null> };
      expect(json.layers.headDecal).toBe(published.assetId);
      const wrong = await app.request('/api/v1/avatars/me', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${fx.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ faceId: published.assetId })
      }, fx.env);
      expect(wrong.status).toBe(400);
    } finally {
      fx.close();
    }
  });
});
