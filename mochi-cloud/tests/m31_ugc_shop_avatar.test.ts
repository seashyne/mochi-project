// M31 Cloud tests: 7-slot avatar equip & catalog + creator UGC .glb accessory validation.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';

function createM31MockDb(): D1Database {
  const avatars = new Map<string, Record<string, unknown>>();
  const shopItems: Array<Record<string, unknown>> = [];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('SELECT * FROM user_avatars WHERE user_id = ?')) {
      const a = avatars.get(String(args[0]));
      return { results: a ? [a] : [] };
    }
    if (q.startsWith('INSERT OR IGNORE INTO user_avatars')) {
      const uid = String(args[0]);
      if (!avatars.has(uid)) {
        avatars.set(uid, {
          user_id: args[0], model_type: args[1], head_color: args[2], torso_color: args[3],
          left_arm_color: args[4], right_arm_color: args[5], left_leg_color: args[6], right_leg_color: args[7],
          hat_id: args[8], shirt_id: args[9], pants_id: args[10], face_id: args[11], hair_id: args[12], back_id: args[13], emote_ids: args[14], updated_at: args[15]
        });
      }
      return { results: [] };
    }
    if (q.startsWith('UPDATE user_avatars SET')) {
      const uid = String(args[15]);
      const prev = avatars.get(uid) ?? {};
      avatars.set(uid, {
        ...prev, model_type: args[0], head_color: args[1], torso_color: args[2],
        left_arm_color: args[3], right_arm_color: args[4], left_leg_color: args[5], right_leg_color: args[6],
        hat_id: args[7], shirt_id: args[8], pants_id: args[9], face_id: args[10], hair_id: args[11], back_id: args[12], emote_ids: args[13], updated_at: args[14]
      });
      return { results: [] };
    }
    if (q.startsWith('INSERT INTO shop_items')) {
      shopItems.push({
        id: args[0], creator_id: args[1], slot: args[2], name: args[3], description: args[4],
        price: args[5], status: args[6], asset_key: args[7], thumb_key: args[8], sales: 0, created_at: args[9], updated_at: args[10]
      });
      return { results: [] };
    }
    if (q.startsWith('SELECT * FROM shop_items WHERE id = ?')) {
      const match = shopItems.find((s) => s.id === String(args[0]));
      return { results: match ? [match] : [] };
    }
    return { results: [] };
  };

  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...b: unknown[]) { args = b; return stmt; },
        async all<T>() { return exec(sql, args) as D1Result<T>; },
        async first<T>() { return ((exec(sql, args).results || [])[0] ?? null) as T | null; },
        async run() { exec(sql, args); return { success: true }; }
      };
      return stmt;
    }
  } as unknown as D1Database;
}

describe('M31 7-Slot Avatar Catalog & Creator UGC Upload API', () => {
  it('lists all 7 slots, equips full 7-slot avatar, and validates UGC mesh bounds/triangles', async () => {
    const db = createM31MockDb();
    const env = { DB: db, JWT_SECRET: 'test-secret-key-32-bytes-minimum-length' } as MochiEnv;
    const token = await signToken({ id: 'u1', username: 'alice', email: 'alice@mochi.local', role: 'creator' }, env.JWT_SECRET!);

    const catRes = await app.request('/api/v1/avatars/catalog', {}, env);
    expect(catRes.status).toBe(200);
    const catJson = await catRes.json() as { items: Array<{ kind: string }> };
    const kinds = new Set(catJson.items.map((i) => i.kind));
    for (const expected of ['hat', 'shirt', 'hair', 'face', 'back', 'pants', 'emote']) {
      expect(kinds.has(expected)).toBe(true);
    }

    const equipRes = await app.request('/api/v1/avatars/me', {
      method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hatId: 'hat_crown_royal', hairId: 'hair_spikes', faceId: 'face_shades',
        backId: 'back_wings', shirtId: 'shirt_hoodie_zip', pantsId: 'pants_cargo', emoteIds: ['emote_wave']
      })
    }, env);
    expect(equipRes.status).toBe(200);
    expect((await equipRes.json() as { avatar: Record<string, unknown> }).avatar).toMatchObject({
      hairId: 'hair_spikes', faceId: 'face_shades', backId: 'back_wings', pantsId: 'pants_cargo', emoteIds: ['emote_wave']
    });

    const badTris = await app.request('/api/v1/avatars/ugc', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: 'hat', name: 'Dense Crown', triangleCount: 9000, extents: [0.5, 0.5, 0.5] })
    }, env);
    expect(badTris.status).toBe(400);

    const goodUgc = await app.request('/api/v1/avatars/ugc', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: 'back', name: 'Mecha Jetpack', price: 80, triangleCount: 950, extents: [0.8, 0.9, 0.6], assetKey: 'jetpack.glb' })
    }, env);
    expect(goodUgc.status).toBe(201);
  });
});
