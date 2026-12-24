// Phase 1 of the avatar roadmap: admin moderation of wearable assets.
// Runs every migration on real SQLite, then drives the HTTP routes end to end.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { registerAvatarAsset } from '../src/services/avatarAssetDb';
import { checkPublishText } from '../src/services/displayNamePolicy';
import { purchaseShopItem } from '../src/services/shopDb';

const SECRET = 'test-secret-key-32-bytes-minimum-length';
const ASSET_ID = 'asset_mod_hat';
const NOW = '2026-12-18T00:00:00.000Z';

interface Fixture {
  env: MochiEnv;
  close: () => void;
  adminToken: string;
  buyerToken: string;
  otherToken: string;
  creatorToken: string;
}

async function setup(): Promise<Fixture> {
  const { db, close } = createMigratedSqliteD1();
  const users: Array<[string, number, string, string]> = [
    ['usr_admin_mod', 9101, 'modadmin', 'admin'],
    ['usr_creator_mod', 9102, 'modcreator', 'creator'],
    ['usr_buyer_mod', 9103, 'modbuyer', 'player'],
    ['usr_other_mod', 9104, 'modother', 'player']
  ];
  for (const [id, numericId, username, role] of users) {
    await db.prepare(
      `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'x', ?, ?, 1, 500, 0, ?, ?)`
    ).bind(id, numericId, username, `${username}@mochi.test`, username, role, NOW, NOW).run();
  }

  // A priced creator hat that the buyer already owns.
  await registerAvatarAsset(db, {
    assetId: ASSET_ID, slot: 'hat', name: 'Mod Test Hat', primitiveStyle: 'beanie', color: '#00e5ff'
  });
  await db.prepare(
    `INSERT INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
     VALUES (?, 'usr_creator_mod', 'hat', 'Mod Test Hat', 'Test hat', 50, 'approved', 'hat_mod', NULL, 0, ?, ?)`
  ).bind(ASSET_ID, NOW, NOW).run();
  await db.prepare(
    `INSERT INTO inventory (user_id, item_id, acquired_at, price_paid) VALUES ('usr_buyer_mod', ?, ?, 50)`
  ).bind(ASSET_ID, NOW).run();
  await db.prepare(
    `INSERT INTO user_avatars (user_id, hat_id, updated_at) VALUES ('usr_buyer_mod', ?, ?)`
  ).bind(ASSET_ID, NOW).run();

  const tokenFor = (id: string, username: string, role: string) =>
    signToken({ id, username, email: `${username}@mochi.test`, role }, SECRET);

  return {
    env: {
      DB: db,
      JWT_SECRET: SECRET,
      ACCESS_ASSETS_URL: 'https://access-assets.tonnam.online'
    } as MochiEnv,
    close,
    adminToken: await tokenFor('usr_admin_mod', 'modadmin', 'admin'),
    creatorToken: await tokenFor('usr_creator_mod', 'modcreator', 'creator'),
    buyerToken: await tokenFor('usr_buyer_mod', 'modbuyer', 'player'),
    otherToken: await tokenFor('usr_other_mod', 'modother', 'player')
  };
}

function adminRequest(env: MochiEnv, token: string | null, path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return app.request(path, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } }, env);
}

function patchStatus(env: MochiEnv, token: string | null, status: string, reason?: string) {
  return adminRequest(env, token, `/api/v1/admin/avatar-assets/${ASSET_ID}`, {
    method: 'PATCH',
    body: JSON.stringify(reason === undefined ? { status } : { status, reason })
  });
}

async function resolveDescriptor(env: MochiEnv, token?: string) {
  const res = await app.request(
    `/api/v1/avatars/assets/resolve?ids=${ASSET_ID}`,
    token ? { headers: { Authorization: `Bearer ${token}` } } : {},
    env
  );
  const json = (await res.json()) as { descriptors: Array<{ status: string; render: unknown }> };
  return json.descriptors[0];
}

async function catalogIds(env: MochiEnv): Promise<string[]> {
  const res = await app.request('/api/v1/avatars/catalog', {}, env);
  const json = (await res.json()) as { items: Array<{ id: string }> };
  return json.items.map((item) => item.id);
}

async function appearanceHat(env: MochiEnv, token?: string): Promise<string | null> {
  const res = await app.request(
    '/api/v1/avatars/usr_buyer_mod/appearance',
    token ? { headers: { Authorization: `Bearer ${token}` } } : {},
    env
  );
  const json = (await res.json()) as { layers: { hat: string | null } };
  return json.layers.hat;
}

function equipHat(env: MochiEnv, token: string) {
  return app.request(
    '/api/v1/avatars/me',
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hatId: ASSET_ID })
    },
    env
  );
}

describe('avatar asset moderation (admin)', () => {
  it('requires an administrator and lists every status', async () => {
    const fx = await setup();
    try {
      expect((await adminRequest(fx.env, null, '/api/v1/admin/avatar-assets')).status).toBe(401);
      expect((await adminRequest(fx.env, fx.creatorToken, '/api/v1/admin/avatar-assets')).status).toBe(403);

      const res = await adminRequest(fx.env, fx.adminToken, '/api/v1/admin/avatar-assets?status=active');
      expect(res.status).toBe(200);
      const json = (await res.json()) as { ok: boolean; total: number; items: Array<{ assetId: string; status: string }> };
      expect(json.ok).toBe(true);
      expect(json.items.some((item) => item.assetId === ASSET_ID && item.status === 'active')).toBe(true);
    } finally {
      fx.close();
    }
  });

  it('validates status and reason, and 404s unknown assets', async () => {
    const fx = await setup();
    try {
      expect((await patchStatus(fx.env, fx.creatorToken, 'blocked', 'x')).status).toBe(403);
      expect((await patchStatus(fx.env, fx.adminToken, 'deleted')).status).toBe(400);
      expect((await patchStatus(fx.env, fx.adminToken, 'blocked')).status).toBe(400);
      expect((await patchStatus(fx.env, fx.adminToken, 'blocked', '   ')).status).toBe(400);
      const missing = await adminRequest(fx.env, fx.adminToken, '/api/v1/admin/avatar-assets/nope', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'delisted' })
      });
      expect(missing.status).toBe(404);
    } finally {
      fx.close();
    }
  });

  it('blocking hides the asset everywhere, stops sales, and writes an audit record', async () => {
    const fx = await setup();
    try {
      expect((await equipHat(fx.env, fx.buyerToken)).status).toBe(200);

      const res = await patchStatus(fx.env, fx.adminToken, 'blocked', 'Copied artwork');
      expect(res.status).toBe(200);
      expect(((await res.json()) as { asset: { status: string } }).asset.status).toBe('blocked');

      const descriptor = await resolveDescriptor(fx.env, fx.buyerToken);
      expect(descriptor.status).toBe('blocked');
      expect(descriptor.render).toBeNull();
      expect(await catalogIds(fx.env)).not.toContain(ASSET_ID);
      expect(await appearanceHat(fx.env, fx.buyerToken)).toBeNull();
      expect((await equipHat(fx.env, fx.buyerToken)).status).toBe(400);
      await expect(purchaseShopItem(fx.env.DB, 'usr_other_mod', ASSET_ID)).rejects.toThrow('not available');

      const audit = await fx.env.DB.prepare(
        "SELECT admin_id, action, target_type, details FROM audit_logs WHERE target_id = ? ORDER BY created_at DESC LIMIT 1"
      ).bind(ASSET_ID).first<{ admin_id: string; action: string; target_type: string; details: string }>();
      expect(audit?.admin_id).toBe('usr_admin_mod');
      expect(audit?.action).toBe('avatar_asset.blocked');
      expect(audit?.target_type).toBe('avatar_asset');
      expect(JSON.parse(audit?.details ?? '{}')).toMatchObject({ previousStatus: 'active', reason: 'Copied artwork' });
    } finally {
      fx.close();
    }
  });

  it('delisting takes the asset off sale while owners keep wearing it', async () => {
    const fx = await setup();
    try {
      expect((await patchStatus(fx.env, fx.adminToken, 'delisted')).status).toBe(200);

      expect(await catalogIds(fx.env)).not.toContain(ASSET_ID);
      expect((await resolveDescriptor(fx.env)).render).toBeNull();
      expect((await resolveDescriptor(fx.env, fx.otherToken)).render).toBeNull();

      const ownerView = await resolveDescriptor(fx.env, fx.buyerToken);
      expect(ownerView.status).toBe('delisted');
      expect(ownerView.render).not.toBeNull();
      expect(await appearanceHat(fx.env, fx.buyerToken)).toBe(ASSET_ID);
      expect(await appearanceHat(fx.env, fx.otherToken)).toBeNull();
      expect((await equipHat(fx.env, fx.buyerToken)).status).toBe(200);
      expect((await equipHat(fx.env, fx.otherToken)).status).toBe(400);
      await expect(purchaseShopItem(fx.env.DB, 'usr_other_mod', ASSET_ID)).rejects.toThrow('not available');
    } finally {
      fx.close();
    }
  });

  it('restoring to active makes the asset visible and sellable again', async () => {
    const fx = await setup();
    try {
      await patchStatus(fx.env, fx.adminToken, 'blocked', 'Mistake');
      expect((await patchStatus(fx.env, fx.adminToken, 'active')).status).toBe(200);

      expect(await catalogIds(fx.env)).toContain(ASSET_ID);
      expect((await resolveDescriptor(fx.env)).render).not.toBeNull();
      expect(await appearanceHat(fx.env, fx.buyerToken)).toBe(ASSET_ID);
      const purchase = await purchaseShopItem(fx.env.DB, 'usr_other_mod', ASSET_ID);
      expect(purchase.inventoryItem.itemId).toBe(ASSET_ID);
    } finally {
      fx.close();
    }
  });
});

describe('published text filter', () => {
  it('refuses blocked words and scam links in names and descriptions', () => {
    expect(checkPublishText('Golden Crown')).toBeNull();
    expect(checkPublishText('Nice hat', 'Warm and soft')).toBeNull();
    expect(checkPublishText('Fuck hat')).toContain('Name');
    expect(checkPublishText('Nice hat', 'get free robux-free stuff')).toContain('Description');
  });

  it('rejects a UGC accessory with a blocked name and accepts a clean one', async () => {
    const fx = await setup();
    try {
      const bad = await app.request(
        '/api/v1/avatars/ugc',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${fx.creatorToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot: 'hat', name: 'Shit Crown', triangleCount: 120, extents: [0.5, 0.5, 0.5], price: 0 })
        },
        fx.env
      );
      expect(bad.status).toBe(400);

      const good = await app.request(
        '/api/v1/avatars/ugc',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${fx.creatorToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot: 'hat', name: 'Copper Crown', triangleCount: 120, extents: [0.5, 0.5, 0.5], price: 0 })
        },
        fx.env
      );
      expect(good.status).toBe(201);
      const created = (await good.json()) as { item: { id: string; name: string } };
      expect(created.item.name).toBe('Copper Crown');
      expect(await catalogIds(fx.env)).toContain(created.item.id);
    } finally {
      fx.close();
    }
  });
});
