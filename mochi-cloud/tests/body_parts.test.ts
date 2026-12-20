// Per-part avatar assets: upload, registry, equip validation and persistence.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { inspectPartGlb } from '../src/routes/bodyParts';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import type { MochiEnv } from '../src/types/env';

const SECRET = 'body-part-test-secret-32-bytes';
const USER = { id: 'usr_test_parts_001', username: 'partsmith', email: 'parts@game.lenout.com', role: 'creator' };

function partGlb(triangles: number, half: [number, number, number] = [0.2, 0.3, 0.2]): Uint8Array {
  const gltf = {
    asset: { version: '2.0' },
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
    accessors: [
      { count: triangles * 3, min: half.map((v) => -v), max: half },
      { count: triangles * 3 }
    ]
  };
  const raw = new TextEncoder().encode(JSON.stringify(gltf));
  const padded = new Uint8Array(Math.ceil(raw.length / 4) * 4);
  padded.fill(0x20); // glTF JSON chunks are padded with spaces
  padded.set(raw);
  const bytes = new Uint8Array(20 + padded.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, padded.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(padded, 20);
  return bytes;
}

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ASSETS: { put: async () => ({ key: 'stored', size: 1 }) } as unknown as R2Bucket,
    GAME_ROOM: {} as DurableObjectNamespace,
    ENVIRONMENT: 'test',
    ALLOWED_ORIGINS: 'https://tonnam.online',
    JWT_SECRET: SECRET
  } as MochiEnv;
}

async function call(env: MochiEnv, path: string, init: { token?: string; body?: ArrayBuffer | string | Uint8Array; contentType?: string; method?: string } = {}) {
  const body = init.body instanceof Uint8Array
    ? init.body.buffer.slice(init.body.byteOffset, init.body.byteOffset + init.body.byteLength) as ArrayBuffer
    : init.body;
  return app.request(path, {
    method: init.method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(init.contentType ? { 'Content-Type': init.contentType } : {}),
      'X-Requested-With': 'mochi'
    },
    ...(body === undefined ? {} : { body })
  }, env);
}

async function seedUser(db: D1Database): Promise<void> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO users (id, username, email, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, 'hash', 'creator', ?, ?)`
  ).bind(USER.id, USER.username, USER.email, now, now).run();
}

describe('creator body parts', () => {
  it('reads GLB triangle counts without loading meshes', () => {
    expect(inspectPartGlb(partGlb(120))).toEqual({ triangles: 120, extents: [0.4, 0.6, 0.4] });
    expect(inspectPartGlb(new Uint8Array(12))).toBeNull();
  });

  it('publishes a head mesh and can equip it independently', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      const res = await call(env, '/api/v1/avatars/body-part?part=head&name=Round%20Head&price=0', {
        token, body: partGlb(120), contentType: 'model/gltf-binary'
      });
      expect(res.status).toBe(201);
      const published = (await res.json()) as { assetId: string };
      const row = await db.prepare('SELECT slot, render_type, kind FROM avatar_assets WHERE asset_id = ?').bind(published.assetId)
        .first<{ slot: string; render_type: string; kind: string }>();
      expect(row).toMatchObject({ slot: 'head', render_type: 'glb', kind: 'bodyPart' });

      const put = await call(env, '/api/v1/avatars/me', {
        token, method: 'PUT', contentType: 'application/json',
        body: JSON.stringify({ partIds: { head: published.assetId } })
      });
      expect(put.status).toBe(200);
      const avatar = (await put.json()) as { avatar: { partIds: Record<string, string> } };
      expect(avatar.avatar.partIds.head).toBe(published.assetId);
      const column = await db.prepare('SELECT part_ids FROM user_avatars WHERE user_id = ?').bind(USER.id)
        .first<{ part_ids: string }>();
      expect(JSON.parse(column!.part_ids).head).toBe(published.assetId);
    } finally {
      close();
    }
  });

  it('rejects bad slots, malformed GLBs and wrong slots on equip', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const env = makeEnv(db);
      await seedUser(db);
      const token = await signToken(USER, SECRET);
      expect((await call(env, '/api/v1/avatars/body-part?part=tail&name=Bad', {
        token, body: partGlb(10), contentType: 'model/gltf-binary'
      })).status).toBe(400);
      expect((await call(env, '/api/v1/avatars/body-part?part=head&name=Bad', {
        token, body: new Uint8Array(40), contentType: 'model/gltf-binary'
      })).status).toBe(400);
      expect((await call(env, '/api/v1/avatars/body-part?part=head&name=Bad', {
        token, body: partGlb(10, [3, 3, 3]), contentType: 'model/gltf-binary'
      })).status).toBe(400);
      expect((await call(env, '/api/v1/avatars/body-part?part=head&name=Bad', {
        token, body: partGlb(10), contentType: 'image/png'
      })).status).toBe(415);
      const put = await call(env, '/api/v1/avatars/me', {
        token, method: 'PUT', contentType: 'application/json',
        body: JSON.stringify({ partIds: { head: 'ugc_shirt_missing' } })
      });
      expect(put.status).toBe(400);
      const rows = await db.prepare("SELECT COUNT(*) AS n FROM avatar_assets WHERE kind = 'bodyPart'").first<{ n: number }>();
      expect(rows?.n).toBe(0);
    } finally {
      close();
    }
  });
});
