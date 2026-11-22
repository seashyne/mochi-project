// M32 Cloud tests: Public Creator Toolbox Marketplace, automated unsafe script scanner & use counter.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { scanToolboxSafety } from '../src/routes/toolbox';
import type { MochiEnv } from '../src/types/env';

function createToolboxMockDb(): D1Database {
  const rows: Array<Record<string, unknown>> = [
    {
      id: 'tb_speed_pad', creator_id: 'usr_admin_master_001', creator_name: 'MochiOfficial',
      kind: 'model', name: 'Neon Speed Booster', description: 'Jump pad preset',
      payload_json: '{"type":"jump_pad","name":"SpeedBooster"}', uses_count: 10, verified: 1, has_unsafe_patterns: 0, created_at: '2026-11-22'
    }
  ];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM toolbox_items')) return { results: rows };
    if (q.startsWith('INSERT INTO toolbox_items')) {
      rows.push({
        id: args[0], creator_id: args[1], creator_name: args[2], kind: args[3], name: args[4],
        description: args[5], payload_json: args[6], uses_count: 0, verified: 1, has_unsafe_patterns: 0, created_at: args[7]
      });
      return { results: [] };
    }
    if (q.startsWith('UPDATE toolbox_items SET uses_count')) {
      const m = rows.find((r) => r.id === String(args[0]));
      if (m) m.uses_count = Number(m.uses_count) + 1;
      return { results: [] };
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

describe('M32 Public Creator Toolbox API', () => {
  it('lists assets, blocks unsafe dynamic code patterns, and increments usage on insert', async () => {
    const db = createToolboxMockDb();
    const env = { DB: db, JWT_SECRET: 'test-secret-key-32-bytes-minimum-length' } as MochiEnv;
    const token = await signToken({ id: 'u1', username: 'alice', email: 'alice@mochi.local', role: 'creator' }, env.JWT_SECRET!);

    expect(scanToolboxSafety('loadstring("bad")()').safe).toBe(false);
    expect(scanToolboxSafety('local x = 5').safe).toBe(true);

    const listRes = await app.request('/api/v1/toolbox', {}, env);
    expect(listRes.status).toBe(200);
    expect(((await listRes.json()) as { items: Array<{ id: string }> }).items[0].id).toBe('tb_speed_pad');

    const blockedRes = await app.request('/api/v1/toolbox', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'script', name: 'Bad Script', payload: { luaScript: 'eval("steal")' } })
    }, env);
    expect(blockedRes.status).toBe(422);

    const createRes = await app.request('/api/v1/toolbox', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'model', name: 'Bridge Prefab', payload: { type: 'platform' } })
    }, env);
    expect(createRes.status).toBe(201);

    const useRes = await app.request('/api/v1/toolbox/tb_speed_pad/use', { method: 'POST' }, env);
    expect(useRes.status).toBe(200);
  });
});
