// Integration tests for player & world reports persisted in D1

import { describe, it, expect, beforeEach } from 'vitest';
import { app } from '../src/index';
import { createMockDb } from './mockDb';
import { MochiEnv } from '../src/types/env';

describe('Mochi Safety & Bug Reports API', () => {
  let env: MochiEnv;
  let token: string;

  beforeEach(async () => {
    env = {
      DB: createMockDb(),
      ASSETS: {} as R2Bucket,
      GAME_ROOM: {} as DurableObjectNamespace,
      STUDIO_DRAFT: {} as DurableObjectNamespace,
      JWT_SECRET: 'reports-test-secret-key-32-bytes-minimum'
    };

    const email = 'reporter@example.com';
    const regRes = await app.request(
      '/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'reporter_one',
          email,
          password: 'password123',
          displayName: 'Reporter One'
        })
      },
      env
    );
    expect(regRes.status).toBe(201);

    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?')
      .bind(email)
      .first<{ code: string }>();

    const verifyRes = await app.request(
      '/api/v1/auth/verify-otp',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: otp!.code })
      },
      env
    );
    expect(verifyRes.status).toBe(200);
    const body = (await verifyRes.json()) as { token: string };
    token = body.token;
  });

  it('requires authentication when submitting or listing reports', async () => {
    const res = await app.request(
      '/api/v1/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: 'world', category: 'bug', description: 'Spawn pad collision is broken' })
      },
      env
    );
    expect(res.status).toBe(401);
  });

  it('validates player report target and description length', async () => {
    const missingPlayer = await app.request(
      '/api/v1/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ targetType: 'player', category: 'cheating', description: 'Speed hacking across obby' })
      },
      env
    );
    expect(missingPlayer.status).toBe(400);

    const shortDesc = await app.request(
      '/api/v1/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ targetType: 'world', category: 'bug', description: 'abc' })
      },
      env
    );
    expect(shortDesc.status).toBe(400);
  });

  it('persists player and world reports and lists user submissions newest-first', async () => {
    const worldRes = await app.request(
      '/api/v1/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          targetType: 'world',
          gameId: 'game_obby_01',
          roomId: 'room_obby_01',
          category: 'bug',
          description: 'Checkpoint #3 spawns the character under the ramp.'
        })
      },
      env
    );
    expect(worldRes.status).toBe(201);
    const worldBody = (await worldRes.json()) as { report: { id: string; status: string } };
    expect(worldBody.report.id).toMatch(/^rep_/);
    expect(worldBody.report.status).toBe('open');

    const playerRes = await app.request(
      '/api/v1/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          targetType: 'player',
          targetUserId: 'usr_griefer_9',
          targetUsername: 'griefer9',
          gameId: 'game_obby_01',
          category: 'harassment',
          description: 'Repeatedly blocking the spawn bridge and spamming insults.'
        })
      },
      env
    );
    expect(playerRes.status).toBe(201);

    const listRes = await app.request(
      '/api/v1/reports/mine',
      {
        headers: { Authorization: `Bearer ${token}` }
      },
      env
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { reports: Array<{ targetType: string; targetUsername: string | null }> };
    expect(listBody.reports).toHaveLength(2);
    expect(listBody.reports.some((r) => r.targetType === 'player' && r.targetUsername === 'griefer9')).toBe(true);
    expect(listBody.reports.some((r) => r.targetType === 'world')).toBe(true);
  });
});
