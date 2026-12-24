// Full-body skin: publish through the real clothing flow, equip it, and see it
// in the server-authoritative appearance manifest. Real SQLite migrations.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { encodePng, SKIN } from './pngFixture';

const SECRET = 'avatar-skin-test-secret-32-bytes';
const USER = { id: 'usr_skin_creator', username: 'skinmaker', email: 'skinmaker@mochi.test', role: 'creator' };
const NOW = '2026-12-19T00:00:00.000Z';

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ASSETS: { put: async () => ({ key: 'stored', size: 1 }) } as unknown as R2Bucket,
    JWT_SECRET: SECRET,
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online'
  } as MochiEnv;
}

async function setup() {
  const { db, close } = createMigratedSqliteD1();
  await db.prepare(
    `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
     VALUES (?, 9401, ?, ?, 'x', ?, 'creator', 1, 500, 0, ?, ?)`
  ).bind(USER.id, USER.username, USER.email, USER.username, NOW, NOW).run();
  const token = await signToken(USER, SECRET);
  return { db, close, env: makeEnv(db), token };
}

function publish(env: MochiEnv, token: string, body: Uint8Array) {
  return app.request('/api/v1/avatars/clothing?slot=skin&name=Warm%20Skin&price=0', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer
  }, env);
}

describe('full-body skin', () => {
  it('publishes a flesh-toned skin without the garment nudity hold', async () => {
    const fx = await setup();
    try {
      const png = encodePng({ width: 1024, height: 1024, pixel: () => SKIN });
      const res = await publish(fx.env, fx.token, png);
      expect(res.status).toBe(201);
      const body = (await res.json()) as { assetId: string; scan: { verdict: string } };
      expect(body.assetId).toMatch(/^ugc_skin_/);
      expect(body.scan.verdict).toBe('clean');

      const row = await fx.db.prepare('SELECT slot, status, render_type FROM avatar_assets WHERE asset_id = ?')
        .bind(body.assetId).first<{ slot: string; status: string; render_type: string }>();
      expect(row).toMatchObject({ slot: 'skin', status: 'active', render_type: 'texture' });

      const descriptor = await app.request(`/api/v1/avatars/assets/resolve?ids=${body.assetId}`, {}, fx.env);
      const resolved = (await descriptor.json()) as { descriptors: Array<{ slot: string; render: { type: string } | null }> };
      expect(resolved.descriptors[0]).toMatchObject({ slot: 'skin', render: { type: 'texture' } });
    } finally {
      fx.close();
    }
  });

  it('equips the skin and exposes it in the appearance manifest', async () => {
    const fx = await setup();
    try {
      const png = encodePng({ width: 1024, height: 1024, pixel: () => SKIN });
      const published = (await (await publish(fx.env, fx.token, png)).json()) as { assetId: string };
      const equipped = await app.request('/api/v1/avatars/me', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${fx.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ skinId: published.assetId })
      }, fx.env);
      expect(equipped.status).toBe(200);
      const avatar = (await equipped.json()) as { avatar: { skinId: string } };
      expect(avatar.avatar.skinId).toBe(published.assetId);

      const manifest = await app.request(`/api/v1/avatars/${USER.id}/appearance`, {}, fx.env);
      const json = (await manifest.json()) as { layers: Record<string, string | null>; appearanceVersion: number };
      expect(json.layers.skin).toBe(published.assetId);
      expect(json.appearanceVersion).toBeGreaterThan(1);

      // A skin id cannot be used to fill a different slot.
      const wrong = await app.request('/api/v1/avatars/me', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${fx.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ shirtId: published.assetId })
      }, fx.env);
      expect(wrong.status).toBe(400);
    } finally {
      fx.close();
    }
  });
});
