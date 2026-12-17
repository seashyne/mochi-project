// M-B/M-C cloud tests: immutable version rows append under a stable file id,
// and the quota gate refuses further uploads once a limit is hit.

import { describe, it, expect } from 'vitest';
import {
  appendAssetVersion,
  findCurrentVersion,
  findVersions
} from '../src/services/assetVersionDb';
import {
  checkUploadQuota,
  getCreatorQuota,
  recordUploadUsage,
  DEFAULT_STORAGE_BYTES_LIMIT
} from '../src/services/creatorQuotaDb';

// Minimal D1 fake: only the statements these services issue, with writes
// applied eagerly so sequential logic behaves like the real database.
function makeDb(seed: {
  versions?: Array<Record<string, unknown>>;
  files?: Array<Record<string, unknown>>;
  quotas?: Array<Record<string, unknown>>;
} = {}) {
  const state = {
    versions: seed.versions ?? [],
    files: seed.files ?? [],
    quotas: seed.quotas ?? []
  };
  const today = new Date().toISOString().slice(0, 10);

  function prepare(sql: string) {
    const binds: unknown[] = [];
    const api: Record<string, unknown> = {};
    const self = () => api;
    api.bind = (...args: unknown[]) => {
      binds.push(...args);
      return api;
    };
    api.first = async () => {
      run(sql, binds);
      return pick(sql, binds)[0] ?? null;
    };
    api.all = async () => {
      run(sql, binds);
      return { results: pick(sql, binds) };
    };
    api.run = async () => {
      run(sql, binds);
      return { meta: { changes: 1 } };
    };
    void self;
    return api;
  }

  function run(sql: string, binds: unknown[]): void {
    if (/INSERT OR IGNORE INTO creator_quotas/.test(sql)) {
      if (!state.quotas.some((q) => q.user_id === binds[0])) {
        state.quotas.push({
          user_id: binds[0],
          storage_bytes_limit: binds[1],
          uploads_per_day: binds[2],
          storage_bytes_used: 0,
          uploads_today: 0,
          day: binds[3],
          updated_at: binds[4]
        });
      }
      return;
    }
    if (/UPDATE creator_quotas\s+SET storage_bytes_used/.test(sql)) {
      const q = state.quotas.find((row) => row.user_id === binds[3]);
      if (q) {
        q.storage_bytes_used = Number(q.storage_bytes_used) + Number(binds[0]);
        q.uploads_today = Number(q.uploads_today) + 1;
        q.day = binds[1];
        q.updated_at = binds[2];
      }
      return;
    }
    if (/UPDATE creator_quotas SET uploads_today = 0/.test(sql)) {
      const q = state.quotas.find((row) => row.user_id === binds[2]);
      if (q) {
        q.uploads_today = 0;
        q.day = binds[0];
      }
      return;
    }
    if (/INSERT INTO asset_versions/.test(sql)) {
      state.versions.push({
        id: binds[0], file_id: binds[1], version: binds[2], object_key: binds[3],
        hash: binds[4], size_bytes: binds[5], content_type: binds[6], note: binds[7], created_at: binds[8]
      });
      return;
    }
    if (/UPDATE asset_files SET current_version_id/.test(sql)) {
      const f = state.files.find((row) => row.id === binds[2]);
      if (f) {
        f.current_version_id = binds[0];
        f.updated_at = binds[1];
      }
      return;
    }
  }

  function pick(sql: string, binds: unknown[]): Array<Record<string, unknown>> {
    if (/SELECT \* FROM creator_quotas/.test(sql)) {
      return state.quotas.filter((q) => q.user_id === binds[0]);
    }
    if (/SELECT COALESCE\(MAX\(version\)/.test(sql)) {
      const max = state.versions
        .filter((v) => v.file_id === binds[0])
        .reduce((m, v) => Math.max(m, Number(v.version)), 0);
      return [{ v: max }];
    }
    if (/SELECT \* FROM asset_versions WHERE file_id = \? AND hash = \?/.test(sql)) {
      return state.versions.filter((v) => v.file_id === binds[0] && v.hash === binds[1]);
    }
    if (/SELECT \* FROM asset_versions/.test(sql)) {
      const rowsV = state.versions
        .filter((v) => v.file_id === binds[0])
        .sort((a, b) => Number(b.version) - Number(a.version));
      if (/LIMIT 1/.test(sql)) return rowsV.slice(0, 1);
      return rowsV.slice(0, Number(binds[1] ?? 20));
    }
    return [];
  }

  return { prepare, state, today };
}

type FakeD1 = ReturnType<typeof makeDb> & { state: { versions: unknown[]; files: unknown[]; quotas: Array<Record<string, unknown>> } };

function asD1(fake: FakeD1): D1Database {
  return fake as unknown as D1Database;
}

describe('appendAssetVersion', () => {
  it('appends v1 then v2 under the same file id and advances current', async () => {
    const fake = makeDb({ files: [{ id: 'fil_a' }] }) as FakeD1;
    const db = asD1(fake);
    const now = new Date().toISOString();
    const v1 = await appendAssetVersion(db, { fileId: 'fil_a', objectKey: 'assets/sha256/h1', hash: 'h1', sizeBytes: 10, contentType: 'model/gltf-binary' }, now);
    const v2 = await appendAssetVersion(db, { fileId: 'fil_a', objectKey: 'assets/sha256/h2', hash: 'h2', sizeBytes: 20, contentType: 'model/gltf-binary' }, now);
    expect(v1.version).toBe(1);
    expect(v2.version).toBe(2);
    expect((await findCurrentVersion(db, 'fil_a'))?.id).toBe(v2.id);
    expect((await findVersions(db, 'fil_a')).map((v) => v.version)).toEqual([2, 1]);
    expect(fake.state.files[0]).toMatchObject({ current_version_id: v2.id });
  });

  it('returns the existing row when the hash is unchanged', async () => {
    const fake = makeDb({ files: [{ id: 'fil_b' }] }) as FakeD1;
    const db = asD1(fake);
    const now = new Date().toISOString();
    const first = await appendAssetVersion(db, { fileId: 'fil_b', objectKey: 'assets/sha256/h1', hash: 'h1', sizeBytes: 5, contentType: 'image/png' }, now);
    const again = await appendAssetVersion(db, { fileId: 'fil_b', objectKey: 'assets/sha256/h1', hash: 'h1', sizeBytes: 5, contentType: 'image/png' }, now);
    expect(again.id).toBe(first.id);
    expect(fake.state.versions.length).toBe(1);
  });
});

describe('creator quota gate', () => {
  it('refuses by daily count before storage', async () => {
    const fake = makeDb() as FakeD1;
    const db = asD1(fake);
    await getCreatorQuota(db, 'u1');
    fake.state.quotas[0].uploads_per_day = 1;
    fake.state.quotas[0].uploads_today = 1;
    const guard = await checkUploadQuota(db, 'u1', 10);
    expect(guard.ok).toBe(false);
    expect(guard.reason).toBe('uploads');
  });

  it('refuses by storage when the file would overflow the ceiling', async () => {
    const fake = makeDb() as FakeD1;
    const db = asD1(fake);
    await getCreatorQuota(db, 'u2');
    fake.state.quotas[0].storage_bytes_used = DEFAULT_STORAGE_BYTES_LIMIT - 5;
    const guard = await checkUploadQuota(db, 'u2', 100);
    expect(guard.ok).toBe(false);
    expect(guard.reason).toBe('storage');
  });

  it('records usage after a successful upload', async () => {
    const fake = makeDb() as FakeD1;
    const db = asD1(fake);
    await getCreatorQuota(db, 'u3');
    await recordUploadUsage(db, 'u3', 1000);
    const quota = await getCreatorQuota(db, 'u3');
    expect(quota.storageBytesUsed).toBe(1000);
    expect(quota.uploadsToday).toBe(1);
  });

  it('rolls the day over without resetting storage', async () => {
    const fake = makeDb() as FakeD1;
    const db = asD1(fake);
    fake.state.quotas.push({
      user_id: 'u4',
      storage_bytes_limit: DEFAULT_STORAGE_BYTES_LIMIT,
      uploads_per_day: 500,
      storage_bytes_used: 5000,
      uploads_today: 500,
      day: '2000-01-01',
      updated_at: '2000-01-01T00:00:00.000Z'
    });
    const quota = await getCreatorQuota(db, 'u4');
    expect(quota.uploadsToday).toBe(0);
    expect(quota.storageBytesUsed).toBe(5000);
  });
});
