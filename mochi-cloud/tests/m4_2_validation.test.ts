// M4-2 R5 regression tests for non-string optional field validation across drafts and games routes.

import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { createDraftMockDb } from './mockDraftDb';
import {
  buildGameUpdatePatch,
  buildPublishMetadataPatch
} from '../src/routes/gamesHelpers';
import type { MochiEnv } from '../src/types/env';
import type { Game } from '../src/types/api';

describe('M4-2 R5 Optional String Field Validation Suite', () => {
  let env: MochiEnv;
  let ownerToken: string;

  beforeEach(async () => {
    env = {
      DB: createDraftMockDb(),
      ASSETS: {} as R2Bucket,
      GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://game.lenout.com',
      API_HOSTNAME: 'api-game.lenout.com',
      PUBLIC_ASSETS_URL: 'https://assets-game.lenout.com',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };
    await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'valowner', email: 'val@mochi.dev', password: 'password123', displayName: 'Val' })
    }, env);
    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?')
      .bind('val@mochi.dev').first<{ code: string }>();
    const verifyRes = await app.request('/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'val@mochi.dev', code: otp!.code })
    }, env);
    ownerToken = ((await verifyRes.json()) as { token: string }).token;
  });

  it('POST /games/drafts rejects non-string optional fields (123, {}, [], true) & blank id with 400 and preserves null semantics', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };
    const draftFields = [
      'id', 'versionNumber', 'gameVersion', 'publishVersion',
      'publishedVersionId', 'gameId', 'description', 'slug'
    ];
    for (const field of draftFields) {
      for (const badVal of [123, {}, [], true]) {
        const res = await app.request('/api/v1/games/drafts', {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'D', manifestJson: '{}', [field]: badVal })
        }, env);
        expect(res.status).toBe(400);
      }
    }
    for (const blankId of ['', '   ']) {
      const res = await app.request('/api/v1/games/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'D', manifestJson: '{}', id: blankId })
      }, env);
      expect(res.status).toBe(400);
    }

    const okNull = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: null, title: 'Null Draft', manifestJson: '{}',
        versionNumber: null, gameVersion: null, publishVersion: null,
        publishedVersionId: null, gameId: null, description: null, slug: null
      })
    }, env);
    expect(okNull.status).toBe(201);
    const { draft } = (await okNull.json()) as {
      draft: { id: string; publishVersion: string | null; publishedVersionId: string | null; gameId: string | null; description: string | null; slug: string | null; gameVersion: string };
    };
    expect(draft.id).toBeTruthy();
    expect(draft.gameVersion).toBe('0.1.0');
    expect(draft.publishVersion).toBeNull();
    expect(draft.publishedVersionId).toBeNull();
    expect(draft.gameId).toBeNull();
    expect(draft.description).toBeNull();
    expect(draft.slug).toBeNull();
  });

  it('POST /games, PATCH /games/:id & POST /games/:id/publish reject non-string optional fields with 400 and preserve null clearing', async () => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };

    for (const badCreate of [{ description: 123 }, { thumbnailUrl: [] }, { slug: {} }, { description: true }]) {
      const rCreate = await app.request('/api/v1/games', {
        method: 'POST', headers, body: JSON.stringify({ title: 'Valid', ...badCreate })
      }, env);
      expect(rCreate.status).toBe(400);
    }

    const created = await app.request('/api/v1/games', {
      method: 'POST', headers,
      body: JSON.stringify({ title: 'Meta Game', description: 'Init', thumbnailUrl: 'https://assets-game.lenout.com/t.png' })
    }, env);
    expect(created.status).toBe(201);
    const { game } = (await created.json()) as { game: Game };

    for (const field of ['description', 'thumbnailUrl', 'title', 'slug']) {
      for (const badVal of [123, {}, [], true]) {
        const rPatch = await app.request(`/api/v1/games/${game.id}`, {
          method: 'PATCH', headers, body: JSON.stringify({ [field]: badVal })
        }, env);
        expect(rPatch.status).toBe(400);
      }
    }

    for (const field of ['description', 'thumbnailUrl', 'title', 'changelog', 'draftId']) {
      for (const badVal of [123, {}, [], true]) {
        const rPub = await app.request(`/api/v1/games/${game.id}/publish`, {
          method: 'POST', headers,
          body: JSON.stringify({
            versionNumber: '1.0.0', bundleUrl: 'https://assets-game.lenout.com/b.json', manifestJson: '{}', [field]: badVal
          })
        }, env);
        expect(rPub.status).toBe(400);
      }
    }

    // Null clears description on PATCH while undefined preserves thumbnailUrl
    const clearPatch = await app.request(`/api/v1/games/${game.id}`, {
      method: 'PATCH', headers, body: JSON.stringify({ description: null })
    }, env);
    expect(clearPatch.status).toBe(200);
    expect(((await clearPatch.json()) as { game: Game }).game).toMatchObject({
      description: null, thumbnailUrl: 'https://assets-game.lenout.com/t.png'
    });

    // Null thumbnailUrl/changelog/draftId on publish clears thumbnailUrl without error
    const pubClear = await app.request(`/api/v1/games/${game.id}/publish`, {
      method: 'POST', headers,
      body: JSON.stringify({
        versionNumber: '1.0.1', bundleUrl: 'https://assets-game.lenout.com/b.json', manifestJson: '{}',
        thumbnailUrl: null, changelog: null, draftId: null
      })
    }, env);
    expect(pubClear.status).toBe(200);
    expect(((await pubClear.json()) as { game: Game }).game.thumbnailUrl).toBeNull();

    // Direct helper calls remain safe against non-string inputs
    expect((await buildGameUpdatePatch(env.DB, game, { description: 123 as unknown as string })).patch).toEqual({});
    expect(buildPublishMetadataPatch('{}', {
      versionNumber: '1.0.0', bundleUrl: 'u', manifestJson: '{}', thumbnailUrl: {} as unknown as string
    })).toEqual({});
  });
});
