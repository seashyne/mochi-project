// Animation packs: one purchase grants every emote in the group.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { registerAvatarAsset } from '../src/services/avatarAssetDb';
import { createShopItem } from '../src/services/shopDb';

const SECRET = 'emote-pack-test-secret-32-bytes';
const NOW = '2026-12-19T00:00:00.000Z';
const EMOTES = ['emote_wave_test', 'emote_spin_test'];

async function setup() {
  const { db, close } = createMigratedSqliteD1();
  for (const [id, numericId, username, role] of [
    ['usr_pack_creator', 9701, 'packmaker', 'creator'],
    ['usr_pack_buyer', 9702, 'packbuyer', 'player']
  ] as const) {
    await db.prepare(
      `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'x', ?, ?, 1, 500, 0, ?, ?)`
    ).bind(id, numericId, username, `${username}@mochi.test`, username, role, NOW, NOW).run();
  }
  for (const id of EMOTES) {
    await registerAvatarAsset(db, { assetId: id, slot: 'emote', name: id, primitiveStyle: 'wave', color: '#38bdf8' });
    await createShopItem(db, {
      id, creatorId: 'usr_pack_creator', slot: 'emote', name: id, description: null,
      price: 0, status: 'approved', assetKey: null, thumbKey: null
    });
  }
  const env = { DB: db, JWT_SECRET: SECRET } as MochiEnv;
  return {
    db, close, env,
    creatorToken: await signToken({ id: 'usr_pack_creator', username: 'packmaker', email: 'packmaker@mochi.test', role: 'creator' }, SECRET),
    buyerToken: await signToken({ id: 'usr_pack_buyer', username: 'packbuyer', email: 'packbuyer@mochi.test', role: 'player' }, SECRET)
  };
}

function publish(env: MochiEnv, token: string, price: number, name = 'Starter Pack') {
  return app.request('/api/v1/avatars/emote-packs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, emoteIds: EMOTES, price })
  }, env);
}

function equip(env: MochiEnv, token: string, packId: string) {
  return app.request('/api/v1/avatars/me', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ emotePackId: packId })
  }, env);
}

describe('emote packs', () => {
  it('publishes a pack through the registry and lists it', async () => {
    const fx = await setup();
    try {
      expect((await publish(fx.env, fx.creatorToken, 0, 'Bad Fuck Pack')).status).toBe(400);
      const invalid = await app.request('/api/v1/avatars/emote-packs', {
        method: 'POST',
        headers: { Authorization: `Bearer ${fx.creatorToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Unknown Pack', emoteIds: ['nope'], price: 0 })
      }, fx.env);
      expect(invalid.status).toBe(400);

      const res = await publish(fx.env, fx.creatorToken, 0);
      expect(res.status).toBe(201);
      const body = (await res.json()) as { pack: { id: string; emoteIds: string[] } };
      expect(body.pack.id).toMatch(/^pack_/);
      expect(body.pack.emoteIds).toEqual(EMOTES);
      const shop = await fx.db.prepare('SELECT slot, price FROM shop_items WHERE id = ?').bind(body.pack.id)
        .first<{ slot: string; price: number }>();
      expect(shop).toMatchObject({ slot: 'emote_pack', price: 0 });

      const list = await app.request('/api/v1/avatars/emote-packs', {}, fx.env);
      const listed = (await list.json()) as { packs: Array<{ id: string }> };
      expect(listed.packs.map((p) => p.id)).toContain(body.pack.id);
    } finally {
      fx.close();
    }
  });

  it('offers creators only their own active emotes for pack publishing', async () => {
    const fx = await setup();
    try {
      const path = '/api/v1/avatars/emote-packs/available-emotes';
      expect((await app.request(path, {}, fx.env)).status).toBe(401);
      const buyer = await app.request(path, { headers: { Authorization: `Bearer ${fx.buyerToken}` } }, fx.env);
      expect((await buyer.json() as { emotes: unknown[] }).emotes).toEqual([]);
      const creator = await app.request(path, { headers: { Authorization: `Bearer ${fx.creatorToken}` } }, fx.env);
      expect(creator.status).toBe(200);
      const body = await creator.json() as { emotes: Array<{ id: string; name: string }> };
      expect(body.emotes.map((emote) => emote.id).sort()).toEqual([...EMOTES].sort());
      expect(body.emotes[0].name).toBe(body.emotes[0].id);

      await fx.db.prepare("UPDATE avatar_assets SET status = 'blocked' WHERE asset_id = ?").bind(EMOTES[0]).run();
      const afterBlock = await app.request(path, { headers: { Authorization: `Bearer ${fx.creatorToken}` } }, fx.env);
      expect((await afterBlock.json() as { emotes: Array<{ id: string }> }).emotes.map((e) => e.id)).toEqual([EMOTES[1]]);
    } finally {
      fx.close();
    }
  });

  it('grants every emote in an equipped pack to the avatar manifest', async () => {
    const fx = await setup();
    try {
      const packId = ((await (await publish(fx.env, fx.creatorToken, 0)).json()) as { pack: { id: string } }).pack.id;
      expect((await equip(fx.env, fx.buyerToken, packId)).status).toBe(200);
      const manifest = await app.request('/api/v1/avatars/usr_pack_buyer/appearance', {}, fx.env);
      const json = (await manifest.json()) as { emotePackId: string | null; emoteIds: string[] };
      expect(json.emotePackId).toBe(packId);
      expect(json.emoteIds).toEqual(EMOTES);
      expect((await equip(fx.env, fx.buyerToken, 'pack_missing')).status).toBe(404);
    } finally {
      fx.close();
    }
  });

  it('requires purchase of a priced pack before equipping it', async () => {
    const fx = await setup();
    try {
      const packId = ((await (await publish(fx.env, fx.creatorToken, 50)).json()) as { pack: { id: string } }).pack.id;
      expect((await equip(fx.env, fx.buyerToken, packId)).status).toBe(403);
      const bought = await app.request(`/api/v1/shop/items/${packId}/buy`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fx.buyerToken}`, 'Content-Type': 'application/json' },
        body: '{}'
      }, fx.env);
      expect(bought.status).toBe(200);
      expect((await equip(fx.env, fx.buyerToken, packId)).status).toBe(200);
    } finally {
      fx.close();
    }
  });
});
