// End-to-end M39 tests: Custom Skybox (.exr/.hdr) & 5-map PBR asset pipeline,
// inline serving, access key contentType, and draft/publish validation.

import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { MochiEnv } from '../src/types/env';
import { createAccessMockDb, PipelineBucket } from './mockAccessDb';
import { findFilesByObjectKey } from '../src/services/fileDb';
import { sha256Hex } from '../src/services/sha256';

describe('M39 Custom Skybox & PBR R2 Asset Pipeline', () => {
  let env: MochiEnv;
  let bucket: PipelineBucket;
  let token1: string;
  let token2: string;

  async function registerUser(username: string, email: string) {
    await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password: 'password123', displayName: username })
    }, env);
    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?')
      .bind(email).first<{ code: string }>();
    const res = await app.request('/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: otp!.code })
    }, env);
    return (await res.json()) as { token: string; user: { id: string } };
  }

  async function uploadAsset(token: string, filename: string, contentType: string, payload: string) {
    const bytes = new TextEncoder().encode(payload);
    const sha256 = sha256Hex(bytes);
    const createRes = await app.request('/api/v1/assets/multipart/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ filename, contentType, sizeBytes: bytes.length, sha256 })
    }, env);
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as {
      assetKey: string; uploadId: string; uploadToken: string; contentType: string;
    };
    const partRes = await app.request(
      `/api/v1/assets/multipart/part?key=${encodeURIComponent(created.assetKey)}&uploadId=${created.uploadId}&partNumber=1`,
      { method: 'PUT', headers: { 'X-Upload-Token': created.uploadToken }, body: bytes },
      env
    );
    expect(partRes.status).toBe(200);
    const { etag } = (await partRes.json()) as { etag: string };
    const completeRes = await app.request(
      `/api/v1/assets/multipart/complete?key=${encodeURIComponent(created.assetKey)}&uploadId=${created.uploadId}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Upload-Token': created.uploadToken },
        body: JSON.stringify({ parts: [{ partNumber: 1, etag }] })
      },
      env
    );
    expect(completeRes.status).toBe(200);
    return (await completeRes.json()) as {
      assetKey: string; contentType: string; registered: boolean; fileId?: string; accessKey?: string;
    };
  }

  beforeEach(async () => {
    bucket = new PipelineBucket();
    env = {
      DB: createAccessMockDb(),
      ASSETS: bucket as unknown as R2Bucket,
      GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'https://studio.lenout.com',
      API_HOSTNAME: 'api-game.lenout.com',
      PUBLIC_ASSETS_URL: 'https://assets-game.lenout.com',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };
    token1 = (await registerUser('creator1', 'c1@mochi.dev')).token;
    token2 = (await registerUser('creator2', 'c2@mochi.dev')).token;
  });

  it.each([
    ['sky.exr', 'image/x-exr'],
    ['env.hdr', 'image/vnd.radiance'],
    ['albedo.png', 'image/png'],
    ['normal.jpg', 'image/jpeg'],
    ['rough.jpeg', 'image/jpeg'],
    ['ao.webp', 'image/webp']
  ])('normalizes %s to %s across R2, D1, deduplication, and inline serving', async (filename, expectedMime) => {
    for (const incoming of ['', 'application/octet-stream']) {
      const tag = incoming ? 'octet' : 'empty';
      const done = await uploadAsset(token1, filename, incoming, `${filename}-${tag}`);
      expect(done.contentType).toBe(expectedMime);
      expect(done.registered).toBe(true);
      expect(done.fileId).toBeTruthy();
      expect(done.accessKey).toMatch(/^acc_[0-9a-f]{20}$/);
      expect(bucket.objects.get(done.assetKey)?.contentType).toBe(expectedMime);

      const rows = await findFilesByObjectKey(env.DB, done.assetKey);
      expect(rows[0]).toMatchObject({ kind: 'image', contentType: expectedMime });

      const dedupRes = await app.request('/api/v1/assets/multipart/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
        body: JSON.stringify({
          filename,
          contentType: incoming,
          sizeBytes: new TextEncoder().encode(`${filename}-${tag}`).length,
          sha256: sha256Hex(new TextEncoder().encode(`${filename}-${tag}`))
        })
      }, env);
      expect(await dedupRes.json()).toMatchObject({
        existing: true, contentType: expectedMime, registered: true, fileId: done.fileId, accessKey: done.accessKey
      });

      const serve = await app.request(`/api/v1/assets/file/${done.assetKey}`, {
        method: 'GET', headers: { Authorization: `Bearer ${token1}` }
      }, env);
      expect(serve.status).toBe(200);
      expect(serve.headers.get('Content-Type')).toBe(expectedMime);
      expect(serve.headers.get('Content-Disposition')).toBeNull();
      expect(serve.headers.get('Access-Control-Allow-Origin')).toBe('*');
    }
  });

  it('rejects unmapped empty MIME, text/html, and SVG, while keeping .bin octet-stream', async () => {
    const emptyBin = await app.request('/api/v1/assets/multipart/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ filename: 'unknown.bin', contentType: '', sizeBytes: 10 })
    }, env);
    expect(emptyBin.status).toBe(400);

    const htmlExr = await app.request('/api/v1/assets/multipart/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ filename: 'bad.exr', contentType: 'text/html', sizeBytes: 10 })
    }, env);
    expect(htmlExr.status).toBe(400);

    const svgRes = await app.request('/api/v1/assets/multipart/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ filename: 'bad.svg', contentType: 'image/svg+xml', sizeBytes: 10 })
    }, env);
    expect(svgRes.status).toBe(400);

    const bin = await uploadAsset(token1, 'payload.bin', 'application/octet-stream', 'raw-bin');
    expect(bin.contentType).toBe('application/octet-stream');
    expect((await findFilesByObjectKey(env.DB, bin.assetKey))[0].kind).toBe('other');
  });

  it('returns contentType on GET /api/v1/access/keys', async () => {
    await uploadAsset(token1, 'sky.exr', 'application/octet-stream', 'exr-bytes');
    await uploadAsset(token1, 'env.hdr', 'application/octet-stream', 'hdr-bytes');
    await uploadAsset(token1, 'albedo.png', 'application/octet-stream', 'png-bytes');

    const res = await app.request('/api/v1/access/keys', {
      method: 'GET', headers: { Authorization: `Bearer ${token1}` }
    }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { keys: Array<{ name: string; contentType: string; kind: string }> };
    expect(body.keys).toHaveLength(3);
    expect(body.keys.map((k) => [k.name, k.contentType, k.kind])).toEqual(
      expect.arrayContaining([
        ['sky.exr', 'image/x-exr', 'image'],
        ['env.hdr', 'image/vnd.radiance', 'image'],
        ['albedo.png', 'image/png', 'image']
      ])
    );
  });

  it('enforces upload-before-use for all 5 PBR channels and customSkyboxAccessId on drafts & publish', async () => {
    const keys: Record<string, string> = {};
    for (const [field, file] of [
      ['textureAccessId', 'albedo.png'], ['normalTextureAccessId', 'normal.png'],
      ['roughnessTextureAccessId', 'rough.png'], ['metalnessTextureAccessId', 'metal.png'],
      ['aoTextureAccessId', 'ao.png'], ['customSkyboxAccessId', 'sky.exr']
    ]) {
      keys[field] = (await uploadAsset(token1, file, 'application/octet-stream', file)).accessKey!;
    }
    const validManifest = JSON.stringify({
      environment: { customSkyboxAccessId: keys.customSkyboxAccessId },
      objects: [{
        id: 'pbr_box',
        textureAccessId: keys.textureAccessId,
        normalTextureAccessId: keys.normalTextureAccessId,
        roughnessTextureAccessId: keys.roughnessTextureAccessId,
        metalnessTextureAccessId: keys.metalnessTextureAccessId,
        aoTextureAccessId: keys.aoTextureAccessId
      }]
    });

    const okDraft = await app.request('/api/v1/games/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ title: 'PBR Map', manifestJson: validManifest })
    }, env);
    expect(okDraft.status).toBe(201);

    const gameRes = await app.request('/api/v1/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ title: 'PBR Game' })
    }, env);
    const { game } = (await gameRes.json()) as { game: { id: string } };

    const okPublish = await app.request(`/api/v1/games/${game.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ versionNumber: '1.0.0', bundleUrl: 'https://assets-game.lenout.com/b.zip', manifestJson: validManifest })
    }, env);
    expect(okPublish.status).toBe(200);

    const foreign = (await uploadAsset(token2, 'secret.exr', 'application/octet-stream', 'secret')).accessKey!;
    const blocked = (await uploadAsset(token1, 'blocked.png', 'application/octet-stream', 'blocked')).accessKey!;
    await app.request(`/api/v1/access/keys/${blocked}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ status: 'blocked' })
    }, env);
    const missing = `acc_${'f'.repeat(20)}`;

    for (const badId of [missing, foreign, blocked]) {
      for (const field of [
        'textureAccessId', 'normalTextureAccessId', 'roughnessTextureAccessId',
        'metalnessTextureAccessId', 'aoTextureAccessId', 'customSkyboxAccessId'
      ]) {
        const badManifest = field === 'customSkyboxAccessId'
          ? JSON.stringify({ environment: { customSkyboxAccessId: badId }, objects: [] })
          : JSON.stringify({ objects: [{ id: 'obj_1', [field]: badId }] });

        const badDraft = await app.request('/api/v1/games/drafts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
          body: JSON.stringify({ title: 'Bad Draft', manifestJson: badManifest })
        }, env);
        expect(badDraft.status).toBe(400);

        const badPublish = await app.request(`/api/v1/games/${game.id}/publish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
          body: JSON.stringify({ versionNumber: '1.0.1', bundleUrl: 'https://assets-game.lenout.com/b.zip', manifestJson: badManifest })
        }, env);
        expect(badPublish.status).toBe(400);
      }
    }
  });

  it('normalizes single-shot PUT /api/v1/assets/upload .exr and .hdr from key extension', async () => {
    for (const [key, expected] of [
      ['assets/uploads/creator1/sky.exr', 'image/x-exr'],
      ['assets/uploads/creator1/env.hdr', 'image/vnd.radiance']
    ]) {
      const res = await app.request(`/api/v1/assets/upload?key=${encodeURIComponent(key)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token1}` },
        body: 'hdr-data'
      }, env);
      expect(res.status).toBe(200);
      expect(bucket.objects.get(key)?.contentType).toBe(expected);
      expect((await findFilesByObjectKey(env.DB, key))[0]).toMatchObject({ kind: 'image', contentType: expected });
    }
  });
});
