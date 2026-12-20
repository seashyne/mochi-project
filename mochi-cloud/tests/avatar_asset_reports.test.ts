// Phase 1 follow-up: a player-facing report button on wearable assets.
// Drives the HTTP route end to end on real SQLite (every migration applied).

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { registerAvatarAsset } from '../src/services/avatarAssetDb';

const SECRET = 'test-secret-key-32-bytes-minimum-length';
const ASSET_ID = 'asset_report_hat';
const NOW = '2026-12-19T00:00:00.000Z';

interface Fixture {
  env: MochiEnv;
  close: () => void;
  adminToken: string;
  ownerToken: string;
  playerToken: string;
  otherToken: string;
}

async function setup(): Promise<Fixture> {
  const { db, close } = createMigratedSqliteD1();
  const users: Array<[string, number, string, string]> = [
    ['usr_admin_rep', 9201, 'repadmin', 'admin'],
    ['usr_owner_rep', 9202, 'repowner', 'creator'],
    ['usr_player_rep', 9203, 'repplayer', 'player'],
    ['usr_other_rep', 9204, 'repother', 'player']
  ];
  for (const [id, numericId, username, role] of users) {
    await db.prepare(
      `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'x', ?, ?, 1, 500, 0, ?, ?)`
    ).bind(id, numericId, username, `${username}@mochi.test`, username, role, NOW, NOW).run();
  }

  await registerAvatarAsset(db, {
    assetId: ASSET_ID, slot: 'hat', name: 'Reportable Hat', primitiveStyle: 'beanie', color: '#22d3ee'
  });
  await db.prepare(
    `INSERT INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
     VALUES (?, 'usr_owner_rep', 'hat', 'Reportable Hat', 'Creator hat', 0, 'approved', NULL, NULL, 0, ?, ?)`
  ).bind(ASSET_ID, NOW, NOW).run();

  const tokenFor = (id: string, username: string, role: string) =>
    signToken({ id, username, email: `${username}@mochi.test`, role }, SECRET);

  return {
    env: { DB: db, JWT_SECRET: SECRET } as MochiEnv,
    close,
    adminToken: await tokenFor('usr_admin_rep', 'repadmin', 'admin'),
    ownerToken: await tokenFor('usr_owner_rep', 'repowner', 'creator'),
    playerToken: await tokenFor('usr_player_rep', 'repplayer', 'player'),
    otherToken: await tokenFor('usr_other_rep', 'repother', 'player')
  };
}

function report(env: MochiEnv, token: string | null, body: Record<string, unknown>) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return app.request('/api/v1/avatar-assets/reports', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  }, env);
}

const validBody = { assetId: ASSET_ID, why: 'inappropriate', description: 'The artwork contains offensive imagery' };

describe('asset report route', () => {
  it('requires a signed-in reporter', async () => {
    const fx = await setup();
    try {
      expect((await report(fx.env, null, validBody)).status).toBe(401);
    } finally {
      fx.close();
    }
  });

  it('validates body fields, unknown assets, own assets and blocked assets', async () => {
    const fx = await setup();
    try {
      expect((await report(fx.env, fx.playerToken, { ...validBody, assetId: '' })).status).toBe(400);
      expect((await report(fx.env, fx.playerToken, { ...validBody, why: 'mean' })).status).toBe(400);
      expect((await report(fx.env, fx.playerToken, { ...validBody, description: 'hi' })).status).toBe(400);
      expect((await report(fx.env, fx.playerToken, { ...validBody, description: 'x'.repeat(1001) })).status).toBe(400);
      expect((await report(fx.env, fx.playerToken, { ...validBody, assetId: 'hat_does_not_exist' })).status).toBe(404);
      expect((await report(fx.env, fx.ownerToken, validBody)).status).toBe(400);

      await fx.env.DB.prepare("UPDATE avatar_assets SET status = 'blocked' WHERE asset_id = ?").bind(ASSET_ID).run();
      expect((await report(fx.env, fx.playerToken, validBody)).status).toBe(400);
    } finally {
      fx.close();
    }
  });

  it('writes an open report into the admin queue and refuses a duplicate from the same reporter', async () => {
    const fx = await setup();
    try {
      const res = await report(fx.env, fx.playerToken, validBody);
      expect(res.status).toBe(201);
      const json = (await res.json()) as { success: boolean; report: { id: string; status: string } };
      expect(json.success).toBe(true);
      expect(json.report.status).toBe('open');

      // The admin queue lists the report with its asset target.
      const queue = await app.request(
        '/api/v1/admin/reports?status=open',
        { headers: { Authorization: `Bearer ${fx.adminToken}` } },
        fx.env
      );
      expect(queue.status).toBe(200);
      const list = (await queue.json()) as { reports: Array<{ id: string; targetType: string; targetUserId: string; category: string }> };
      const row = list.reports.find((r) => r.id === json.report.id);
      expect(row).toMatchObject({ targetType: 'asset', targetUserId: ASSET_ID, category: 'inappropriate' });

      // Same reporter, same asset, still open -> 409. A different reporter can still report.
      expect((await report(fx.env, fx.playerToken, validBody)).status).toBe(409);
      expect((await report(fx.env, fx.otherToken, { ...validBody, why: 'stolen_art' })).status).toBe(201);

      // After an admin dismisses the open report, the same reporter may report again.
      const dismissed = await app.request(
        `/api/v1/admin/reports/${json.report.id}/resolve`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${fx.adminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'dismiss' })
        },
        fx.env
      );
      expect(dismissed.status).toBe(200);
      expect((await report(fx.env, fx.playerToken, { ...validBody, why: 'spam' })).status).toBe(201);
    } finally {
      fx.close();
    }
  });

  it('caps reports per reporter per day', async () => {
    const fx = await setup();
    try {
      for (let i = 0; i < 10; i++) {
        const res = await report(fx.env, fx.playerToken, { ...validBody, description: `spam wave number ${i}` });
        expect(res.status).toBe(201);
        await fx.env.DB.prepare(
          "UPDATE player_reports SET status = 'resolved' WHERE reporter_id = 'usr_player_rep'"
        ).run();
      }
      const capped = await report(fx.env, fx.playerToken, validBody);
      expect(capped.status).toBe(429);
      // Another reporter is unaffected.
      expect((await report(fx.env, fx.otherToken, validBody)).status).toBe(201);
    } finally {
      fx.close();
    }
  });
});
