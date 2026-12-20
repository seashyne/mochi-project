// Featured shelf: real rows, explicit admin curation, honest empty state.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { createShopItem } from '../src/services/shopDb';

const SECRET = 'featured-shelf-test-secret-32-bytes';
const NOW = '2026-12-19T00:00:00.000Z';
const ITEM_ID = 'hat_featured_test';

async function setup() {
  const { db, close } = createMigratedSqliteD1();
  const users: Array<[string, number, string, string]> = [
    ['usr_feat_admin', 9301, 'featadmin', 'admin'],
    ['usr_feat_creator', 9302, 'featcreator', 'creator']
  ];
  for (const [id, numericId, username, role] of users) {
    await db.prepare(
      `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'x', ?, ?, 1, 500, 0, ?, ?)`
    ).bind(id, numericId, username, `${username}@mochi.test`, username, role, NOW, NOW).run();
  }
  await createShopItem(db, {
    id: ITEM_ID, creatorId: 'usr_feat_creator', slot: 'hat', name: 'Feature Me Hat',
    description: 'Real published item', price: 0, status: 'approved', assetKey: null, thumbKey: null
  });
  const tokenFor = (id: string, username: string, role: string) =>
    signToken({ id, username, email: `${username}@mochi.test`, role }, SECRET);
  const env = { DB: db, JWT_SECRET: SECRET } as MochiEnv;
  return {
    env, close,
    adminToken: await tokenFor('usr_feat_admin', 'featadmin', 'admin'),
    creatorToken: await tokenFor('usr_feat_creator', 'featcreator', 'creator')
  };
}

function featured(env: MochiEnv) {
  return app.request('/api/v1/shop/items?featured=1', {}, env);
}

function toggle(env: MochiEnv, token: string | null, featuredFlag: boolean) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return app.request(`/api/v1/admin/shop-items/${ITEM_ID}/feature`, {
    method: 'POST', headers, body: JSON.stringify({ featured: featuredFlag })
  }, env);
}

describe('featured shelf', () => {
  it('starts empty rather than filling itself with sample items', async () => {
    const fx = await setup();
    try {
      const res = await featured(fx.env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { items: Array<{ id: string }> };
      expect(body.items).toEqual([]);
    } finally {
      fx.close();
    }
  });

  it('requires an admin and a boolean flag', async () => {
    const fx = await setup();
    try {
      expect((await toggle(fx.env, null, true)).status).toBe(401);
      expect((await toggle(fx.env, fx.creatorToken, true)).status).toBe(403);
      const bad = await app.request(`/api/v1/admin/shop-items/${ITEM_ID}/feature`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fx.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ featured: 'yes' })
      }, fx.env);
      expect(bad.status).toBe(400);
      const missing = await app.request('/api/v1/admin/shop-items/nope/feature', {
        method: 'POST',
        headers: { Authorization: `Bearer ${fx.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ featured: true })
      }, fx.env);
      expect(missing.status).toBe(404);
    } finally {
      fx.close();
    }
  });

  it('shows a curated item only after an admin features it, then removes it', async () => {
    const fx = await setup();
    try {
      const on = await toggle(fx.env, fx.adminToken, true);
      expect(on.status).toBe(200);
      expect(((await on.json()) as { featured: boolean }).featured).toBe(true);

      const body = (await featured(fx.env)).json() as Promise<{ items: Array<{ id: string; featured: boolean }> }>;
      const items = (await body).items;
      expect(items.map((item) => item.id)).toContain(ITEM_ID);
      expect(items.find((item) => item.id === ITEM_ID)?.featured).toBe(true);

      const audit = await fx.env.DB.prepare("SELECT action FROM audit_logs WHERE target_id = ? AND action = 'shop_item.featured'")
        .bind(ITEM_ID).first<{ action: string }>();
      expect(audit?.action).toBe('shop_item.featured');

      expect((await toggle(fx.env, fx.adminToken, false)).status).toBe(200);
      const after = (await (await featured(fx.env)).json()) as { items: Array<{ id: string }> };
      expect(after.items.map((item) => item.id)).not.toContain(ITEM_ID);
    } finally {
      fx.close();
    }
  });
});
