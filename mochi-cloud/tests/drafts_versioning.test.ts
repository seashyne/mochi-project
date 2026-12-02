// M4-2 Tests: Separate Save/Game/Publish versioning, gameId ON CONFLICT linking, and Experience Settings normalization.

import { describe, it, expect, beforeEach } from 'vitest';
import { app } from '../src/index';
import { createDraftMockDb } from './mockDraftDb';
import { MochiEnv } from '../src/types/env';
import type { StudioDraftRecord } from '../src/services/draftDb';
import { persistCollabDraft } from '../src/services/draftPersistence';

describe('M4-2 Studio Draft Versioning & Experience Settings', () => {
  let env: MochiEnv;
  let token: string;

  beforeEach(async () => {
    env = {
      DB: createDraftMockDb(),
      ASSETS: {} as R2Bucket,
      GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://game.lenout.com,http://localhost:5173',
      API_HOSTNAME: 'api-game.lenout.com',
      PUBLIC_ASSETS_URL: 'https://assets-game.lenout.com',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };

    await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'vermaker', email: 'ver@mochi.dev', password: 'password123' })
    }, env);
    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?')
      .bind('ver@mochi.dev')
      .first<{ code: string }>();
    const res = await app.request('/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ver@mochi.dev', code: otp!.code })
    }, env);
    token = ((await res.json()) as { token: string }).token;
  });

  it('increments saveVersion monotonically, links gameId on ON CONFLICT, and preserves publishVersion', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const manifest = JSON.stringify({ objects: [] });

    const r1 = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'My World',
        manifestJson: manifest,
        gameVersion: '1.0.0',
        experienceSettings: { gravity: 99, maxPlayers: 200, playability: 'friends', allowShiftLock: false }
      })
    }, env);
    expect(r1.status).toBe(201);
    const d1 = ((await r1.json()) as { draft: StudioDraftRecord }).draft;
    expect(d1.saveVersion).toBe(1);
    expect(d1.gameVersion).toBe('1.0.0');
    expect(d1.publishVersion).toBeNull();
    const parsedExp = JSON.parse(d1.manifestJson).experienceSettings;
    expect(parsedExp.gravity).toBe(40);
    expect(parsedExp.maxPlayers).toBe(60);
    expect(parsedExp.playability).toBe('friends');
    expect(parsedExp.allowShiftLock).toBe(false);

    // Update draft linking gameId & publishVersion, verify saveVersion increments to 2
    const r2 = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: d1.id,
        gameId: 'game-abc',
        title: 'My World',
        manifestJson: manifest,
        gameVersion: '1.1.0',
        publishVersion: '1.0.0',
        publishedVersionId: 'ver-1',
        saveVersion: 1 // lower than server saveVersion+1 -> must still become 2
      })
    }, env);
    expect(r2.status).toBe(200);
    const d2 = ((await r2.json()) as { draft: StudioDraftRecord }).draft;
    expect(d2.saveVersion).toBe(2);
    expect(d2.gameId).toBe('game-abc');
    expect(d2.gameVersion).toBe('1.1.0');
    expect(d2.publishVersion).toBe('1.0.0');
    expect(d2.publishedVersionId).toBe('ver-1');

    // Subsequent autosave without gameId or publishVersion must preserve both and bump saveVersion to 3
    const r3 = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: d1.id,
        title: 'My World Autosave',
        manifestJson: manifest,
        gameVersion: '1.2.0',
        isAutosave: true
      })
    }, env);
    expect(r3.status).toBe(200);
    const d3 = ((await r3.json()) as { draft: StudioDraftRecord }).draft;
    expect(d3.saveVersion).toBe(3);
    expect(d3.gameId).toBe('game-abc');
    expect(d3.publishVersion).toBe('1.0.0');
    expect(d3.publishedVersionId).toBe('ver-1');
    expect(d3.gameVersion).toBe('1.2.0');

    // Collab flush increments saveVersion to 4 and preserves gameId/publishVersion
    const flushed = await persistCollabDraft(env, {
      draftId: d1.id,
      manifestJson: manifest
    });
    expect(flushed?.saveVersion).toBe(4);
    expect(flushed?.gameId).toBe('game-abc');
    expect(flushed?.publishVersion).toBe('1.0.0');
  });

  it('rejects prototype pollution in top-level experienceSettings', async () => {
    const res = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{"title":"Evil","manifestJson":"{}","experienceSettings":{"__proto__":{"polluted":true}}}'
    }, env);
    expect(res.status).toBe(400);
  });
});
