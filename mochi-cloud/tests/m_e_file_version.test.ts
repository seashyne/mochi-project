// M-E: replacing a file's bytes keeps the same file id (and access id).
// The route stores new content-addressed bytes, appends a version row, and
// points the file row at the new key.

import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { filesRouter } from '../src/routes/files';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv, AppVariables } from '../src/types/env';

type Row = Record<string, unknown>;

function makeDb(seed: { files?: Array<Row>; versions?: Array<Row>; users?: Array<Row> } = {}) {
  const state = {
    files: seed.files ?? [],
    versions: seed.versions ?? [],
    users: seed.users ?? [],
    r2: new Map<string, { body: ArrayBuffer; contentType: string }>()
  };
  const fake = {
    prepare(sql: string) {
      const binds: unknown[] = [];
      const stmt: Record<string, unknown> = {};
      stmt.bind = (...args: unknown[]) => {
        binds.push(...args);
        return stmt;
      };
      stmt.first = async () => {
        apply(sql, binds);
        return rows(sql, binds)[0] ?? null;
      };
      stmt.all = async () => {
        apply(sql, binds);
        return { results: rows(sql, binds) };
      };
      stmt.run = async () => {
        const changes = apply(sql, binds);
        return { meta: { changes } };
      };
      return stmt;
    }
  };

  function apply(sql: string, binds: unknown[]): number {
    if (/INSERT INTO asset_versions/.test(sql)) {
      state.versions.push({
        id: binds[0], file_id: binds[1], version: binds[2], object_key: binds[3],
        hash: binds[4], size_bytes: binds[5], content_type: binds[6], note: binds[7], created_at: binds[8]
      });
      return 1;
    }
    if (/UPDATE asset_files SET current_version_id/.test(sql)) {
      const f = state.files.find((row) => row.id === binds[2]);
      if (f) {
        f.current_version_id = binds[0];
        f.updated_at = binds[1];
        return 1;
      }
      return 0;
    }
    if (/UPDATE asset_files SET object_key/.test(sql)) {
      const f = state.files.find((row) => row.id === binds[6]);
      if (f) {
        f.object_key = binds[0];
        f.hash = binds[1];
        f.size_bytes = binds[2];
        f.content_type = binds[3];
        f.scan_status = binds[4];
        f.updated_at = binds[5];
        return 1;
      }
      return 0;
    }
    return 0;
  }

  function rows(sql: string, binds: unknown[]): Array<Row> {
    if (/SELECT \* FROM asset_files WHERE id = \? LIMIT 1/.test(sql)) {
      return state.files.filter((f) => f.id === binds[0]);
    }
    if (/SELECT \* FROM asset_versions WHERE file_id = \? AND hash = \?/.test(sql)) {
      return state.versions.filter((v) => v.file_id === binds[0] && v.hash === binds[1]);
    }
    if (/SELECT COALESCE\(MAX\(version\), 0\)/.test(sql)) {
      const max = state.versions
        .filter((v) => v.file_id === binds[0])
        .reduce((m, v) => Math.max(m, Number(v.version)), 0);
      return [{ v: max }];
    }
    return [];
  }

  const bucket = {
    put: async (key: string, body: ArrayBuffer, options: { httpMetadata?: { contentType?: string } }) => {
      state.r2.set(key, { body, contentType: options?.httpMetadata?.contentType ?? '' });
      return { key, size: body.byteLength };
    }
  };

  return { db: fake as unknown as D1Database, state, bucket: bucket as unknown as R2Bucket };
}

const SECRET = 'test-secret-version';

function makeEnv(db: D1Database, assets: R2Bucket): MochiEnv {
  return {
    DB: db,
    ASSETS: assets,
    ENVIRONMENT: 'test',
    ALLOWED_ORIGINS: 'https://tonnam.online',
    API_HOSTNAME: 'api.tonnam.online',
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
    JWT_SECRET: SECRET
  } as unknown as MochiEnv;
}

function makeApp() {
  const app = new Hono<{ Bindings: MochiEnv; Variables: AppVariables }>();
  app.route('/api/v1/files', filesRouter);
  return app;
}

async function authedPost(app: ReturnType<typeof makeApp>, userId: string, path: string, body: ArrayBuffer, contentType: string): Promise<Response> {
  const token = await signToken(
    { id: userId, username: `u_${userId}`, email: `${userId}@game.tonnam.online`, role: 'creator' },
    SECRET
  );
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Authorization: `Bearer ${token}` },
    body
  }, env0);
}

let env0: MochiEnv;

describe('POST /api/v1/files/:id/version', () => {
  it('stores new bytes, appends a version and keeps the file id', async () => {
    const { db, state, bucket } = makeDb({
      files: [{ id: 'fil_v', owner_id: 'usr_o', object_key: 'assets/sha256/old', hash: 'old', size_bytes: 10, content_type: 'model/gltf-binary', visibility: 'private', scan_status: 'clean' }],
      versions: [{ id: 'ver_v_1', file_id: 'fil_v', version: 1, object_key: 'assets/sha256/old', hash: 'old', size_bytes: 10, content_type: 'model/gltf-binary', note: 'upload', created_at: '2026-12-01T00:00:00Z' }]
    });
    env0 = makeEnv(db, bucket);
    const app = makeApp();
    const bytes = new TextEncoder().encode('new-bytes-v2').buffer as ArrayBuffer;
    const res = await authedPost(app, 'usr_o', '/api/v1/files/fil_v/version', bytes, 'model/gltf-binary');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { file: { id: string; objectKey: string; hash: string }; version: { version: number } };
    expect(body.file.id).toBe('fil_v');
    expect(body.version.version).toBe(2);
    expect(state.versions).toHaveLength(2);
    expect(body.file.objectKey).toBe(`assets/sha256/${body.file.hash}`);
    expect(state.r2.has(body.file.objectKey)).toBe(true);
    expect(state.files[0]).toMatchObject({ id: 'fil_v', scan_status: 'pending' });
  });

  it('refuses a replacement on someone else\'s file', async () => {
    const { db, bucket } = makeDb({
      files: [{ id: 'fil_w', owner_id: 'usr_other', object_key: 'k', hash: 'h', size_bytes: 1, content_type: 'model/gltf-binary', visibility: 'private', scan_status: 'clean' }]
    });
    env0 = makeEnv(db, bucket);
    const app = makeApp();
    const bytes = new TextEncoder().encode('x').buffer as ArrayBuffer;
    const res = await authedPost(app, 'usr_o', '/api/v1/files/fil_w/version', bytes, 'model/gltf-binary');
    expect(res.status).toBe(403);
  });

  it('refuses an unsupported content type', async () => {
    const { db, bucket } = makeDb({
      files: [{ id: 'fil_x', owner_id: 'usr_o', object_key: 'k', hash: 'h', size_bytes: 1, content_type: 'model/gltf-binary', visibility: 'private', scan_status: 'clean' }]
    });
    env0 = makeEnv(db, bucket);
    const app = makeApp();
    const bytes = new TextEncoder().encode('x').buffer as ArrayBuffer;
    const res = await authedPost(app, 'usr_o', '/api/v1/files/fil_x/version', bytes, 'text/html');
    expect(res.status).toBe(415);
  });

  it('reuses the existing version row when bytes are unchanged', async () => {
    const { db, state, bucket } = makeDb({
      files: [{ id: 'fil_y', owner_id: 'usr_o', object_key: 'assets/sha256/h1', hash: 'h1', size_bytes: 3, content_type: 'model/gltf-binary', visibility: 'private', scan_status: 'clean' }],
      versions: [{ id: 'ver_y_1', file_id: 'fil_y', version: 1, object_key: 'assets/sha256/h1', hash: 'h1', size_bytes: 3, content_type: 'model/gltf-binary', note: 'upload', created_at: '2026-12-01T00:00:00Z' }]
    });
    env0 = makeEnv(db, bucket);
    const app = makeApp();
    // 'abc' -> sha256 of 'abc' would differ; use identical seed hash by hashing same bytes is not
    // deterministic to fixture, so run twice with the same bytes and expect one new version only once.
    const bytes = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    const first = await authedPost(app, 'usr_o', '/api/v1/files/fil_y/version', bytes, 'model/gltf-binary');
    const second = await authedPost(app, 'usr_o', '/api/v1/files/fil_y/version', bytes, 'model/gltf-binary');
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const v1 = (await first.json()) as { version: { id: string } };
    const v2 = (await second.json()) as { version: { id: string } };
    expect(v1.version.id).toBe(v2.version.id);
    expect(state.versions.length).toBe(2); // seeded v1 + first replacement
  });
});
