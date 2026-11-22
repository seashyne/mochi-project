// M33 Cloud tests: Edge profanity/scam filter in chat & DMs + AdminPortal Reports Queue resolution.

import { describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import { sanitizeChatText } from '../src/services/profanityFilter';
import type { MochiEnv } from '../src/types/env';

function createM33MockDb(): D1Database {
  const users = [
    { id: 'admin1', username: 'mod', email: 'mod@mochi.local', role: 'admin', is_banned: 0 },
    { id: 'u2', numeric_id: 10002, username: 'bob', display_name: 'Bob', role: 'user', is_banned: 0 }
  ];
  const reports: Array<Record<string, unknown>> = [
    {
      id: 'rep_1', reporter_id: 'u1', reporter_username: 'alice', target_type: 'player',
      target_user_id: 'u2', target_username: 'bob', game_id: 'g1', room_id: 'room_1',
      category: 'harassment', description: 'Spamming scam link', status: 'open', created_at: '2026-11-22'
    }
  ];
  const auditLogs: Array<Record<string, unknown>> = [];

  const exec = (rawSql: string, args: unknown[]) => {
    const q = rawSql.replace(/\s+/g, ' ').trim();
    if (q.includes('FROM player_reports') && q.startsWith('SELECT COUNT')) {
      return { results: [{ cnt: reports.filter((r) => !args.length || r.status === String(args[0])).length }] };
    }
    if (q.includes('FROM player_reports') && q.includes('WHERE id = ?')) {
      const m = reports.find((r) => r.id === String(args[0]));
      return { results: m ? [m] : [] };
    }
    if (q.includes('FROM player_reports')) {
      return { results: reports.filter((r) => args.length <= 2 || r.status === String(args[0])) };
    }
    if (q.startsWith('UPDATE player_reports SET status = ?')) {
      const m = reports.find((r) => r.id === String(args[1]));
      if (m) m.status = String(args[0]);
      return { results: [] };
    }
    if (q.startsWith('UPDATE users SET is_banned = 1')) {
      const u = users.find((x) => x.id === String(args[1]));
      if (u) u.is_banned = 1;
      return { results: [] };
    }
    if (q.startsWith('INSERT INTO admin_audit_logs')) {
      auditLogs.push({ id: args[0], action: args[3], target_id: args[5] });
      return { results: [] };
    }
    if (q.includes('FROM users WHERE id = ?')) {
      const u = users.find((x) => x.id === String(args[0]));
      return { results: u ? [u] : [] };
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

describe('M33 Trust & Safety Queue & Edge Profanity Filter', () => {
  it('masks profanity and scam URLs consistently across chat & DM sanitizer', () => {
    const clean = sanitizeChatText('Hello team, great jump!');
    expect(clean.flagged).toBe(false);
    expect(clean.filtered).toBe('Hello team, great jump!');

    const bad = sanitizeChatText('What the fuck check discord.gg/free-scam now');
    expect(bad.flagged).toBe(true);
    expect(bad.filtered).not.toContain('fuck');
    expect(bad.filtered).not.toContain('discord.gg');
    expect(bad.filtered).toContain('[filtered-link]');
  });

  it('lists and resolves player_reports from AdminPortal Reports Queue', async () => {
    const db = createM33MockDb();
    const env = { DB: db, JWT_SECRET: 'test-secret-key-32-bytes-minimum-length' } as MochiEnv;
    const adminToken = await signToken({ id: 'admin1', username: 'mod', email: 'mod@mochi.local', role: 'admin' }, env.JWT_SECRET!);

    const listRes = await app.request('/api/v1/admin/reports?status=open', {
      headers: { Authorization: `Bearer ${adminToken}` }
    }, env);
    expect(listRes.status).toBe(200);
    expect(((await listRes.json()) as { reports: Array<{ id: string }> }).reports[0].id).toBe('rep_1');

    const resolveRes = await app.request('/api/v1/admin/reports/rep_1/resolve', {
      method: 'POST', headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ban_user' })
    }, env);
    expect(resolveRes.status).toBe(200);
    expect(await resolveRes.json()).toMatchObject({ ok: true, report: { id: 'rep_1', status: 'resolved', action: 'ban_user' } });
  });
});
