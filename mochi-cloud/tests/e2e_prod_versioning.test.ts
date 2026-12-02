// Opaque-box E2E tests (Tiers 1-3) for R4 Cloud Versioning, Draft/Game Isolation,
// Experience Settings R2/D1 Round-Trip, and Team Create Collab Permissions.

import { describe, it, expect, beforeEach } from 'vitest';
import { app } from '../src/index';
import { createDraftMockDb } from './mockDraftDb';
import { DraftCollabCore, type CollaboratorPresence } from '../src/do/draftCollabCore';
import type { MochiEnv } from '../src/types/env';

interface DraftView {
  id: string;
  gameId: string | null;
  title: string;
  manifestJson: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
}

interface GameDetailView {
  game: { id: string; currentVersionId: string | null; status: string };
  versions: Array<{ id: string; versionNumber: string; manifestJson: string; status: string }>;
}

function inMemoryR2(): R2Bucket {
  const store = new Map<string, string>();
  return {
    put: async (key: string, value: string) => { store.set(key, value); return {} as R2Object; },
    get: async (key: string) => (store.has(key) ? ({ text: async () => store.get(key) as string } as R2ObjectBody) : null),
    head: async (key: string) => (store.has(key) ? ({ key } as R2Object) : null)
  } as unknown as R2Bucket;
}

const VALID_MANIFEST = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ objects: [{ id: 'p1', type: 'block' }], scriptCode: 'print(1)', ...extra });

describe('E2E Production R4 (Cloud): Drafts, Publish Isolation & Separate Versioning', () => {
  let env: MochiEnv;
  let ownerToken: string;
  let outsiderToken: string;

  async function registerUser(username: string, email: string): Promise<string> {
    await app.request('/api/v1/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password: 'password123', displayName: username })
    }, env);
    const otp = await env.DB.prepare('SELECT code FROM email_verification_otps WHERE email = ?').bind(email).first<{ code: string }>();
    const verifyRes = await app.request('/api/v1/auth/verify-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: otp!.code })
    }, env);
    return ((await verifyRes.json()) as { token: string }).token;
  }

  async function apiReq(path: string, method: string, token?: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return app.request(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }, env);
  }

  async function jsonOf<T>(res: Response): Promise<T> {
    return (await res.json()) as T;
  }

  beforeEach(async () => {
    env = {
      DB: createDraftMockDb(), ASSETS: inMemoryR2(), GAME_ROOM: {} as DurableObjectNamespace,
      ALLOWED_ORIGINS: 'http://localhost:5173,https://app.mochi.test',
      API_HOSTNAME: 'api.mochi.test', PUBLIC_ASSETS_URL: 'https://assets.mochi.test',
      JWT_SECRET: 'test-secret-key-32-bytes-minimum-length'
    };
    ownerToken = await registerUser('creator_a', 'a@mochi.dev');
    outsiderToken = await registerUser('creator_b', 'b@mochi.dev');
  });

  describe('Tier 1: Core Functional Requirements', () => {
    it('T1-C-1: Monotonic saveVersion & gameVersion persistence on draft save without setting publishVersion', async () => {
      const r1 = await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'Obby Draft', manifestJson: VALID_MANIFEST(), gameVersion: '1.0.0'
      });
      expect(r1.status).toBe(201);
      const d1 = (await jsonOf<{ draft: DraftView }>(r1)).draft;
      expect(d1.saveVersion).toBe(1);
      expect(d1.gameVersion).toBe('1.0.0');
      expect(d1.publishVersion ?? null).toBeNull();
      expect(d1.gameId).toBeNull();

      const d2 = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        id: d1.id, title: 'Obby Draft', manifestJson: VALID_MANIFEST(), gameVersion: '1.1.0'
      }))).draft;
      expect(d2.saveVersion).toBe(2);
      expect(d2.gameVersion).toBe('1.1.0');
      expect(d2.publishVersion ?? null).toBeNull();

      const d3 = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        id: d1.id, title: 'Obby Draft', manifestJson: VALID_MANIFEST(), gameVersion: '1.1.0'
      }))).draft;
      expect(d3.saveVersion).toBe(3);
    });

    it('T1-C-2: Draft saves stay completely isolated from live published game version', async () => {
      const gameId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'Live Obby' }))).game.id;
      await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', ownerToken, {
        versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/v1', manifestJson: VALID_MANIFEST({ experienceSettings: { gravity: 9.8 } })
      });
      await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'Live Obby', gameId, gameVersion: '1.1.0',
        manifestJson: JSON.stringify({ objects: [{ id: 'p2', type: 'block' }], experienceSettings: { gravity: 6.5 } })
      });
      const detail = await jsonOf<GameDetailView>(await apiReq(`/api/v1/games/${gameId}`, 'GET'));
      expect(detail.versions).toHaveLength(1);
      expect(detail.versions[0].versionNumber).toBe('1.0.0');
      expect(JSON.parse(detail.versions[0].manifestJson).experienceSettings.gravity).toBe(9.8);
    });

    it('T1-C-3: Draft-to-game linking & multi-version publish history preserve prior versions', async () => {
      const draftId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'Linked World', manifestJson: VALID_MANIFEST()
      }))).draft.id;
      const gameId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'Linked World' }))).game.id;

      const v1Id = (await jsonOf<{ version: { id: string } }>(await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', ownerToken, {
        versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1.0.0', manifestJson: VALID_MANIFEST(), draftId
      }))).version.id;
      const afterP1 = (await jsonOf<{ draft: DraftView }>(await apiReq(`/api/v1/games/drafts/${draftId}`, 'GET', ownerToken))).draft;
      expect(afterP1).toMatchObject({ gameId, publishVersion: '1.0.0', publishedVersionId: v1Id });

      const v2Id = (await jsonOf<{ version: { id: string } }>(await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', ownerToken, {
        versionNumber: '1.1.0', bundleUrl: 'https://cdn.test/1.1.0', manifestJson: VALID_MANIFEST(), draftId
      }))).version.id;
      const detail = await jsonOf<GameDetailView>(await apiReq(`/api/v1/games/${gameId}`, 'GET'));
      expect(detail.versions).toHaveLength(2);
      expect(detail.game.currentVersionId).toBe(v2Id);
      const afterP2 = (await jsonOf<{ draft: DraftView }>(await apiReq(`/api/v1/games/drafts/${draftId}`, 'GET', ownerToken))).draft;
      expect(afterP2.publishVersion).toBe('1.1.0');
    });

    it('T1-C-4: ExperienceSettings round-trips through inline D1 and >64KB R2-backed drafts', async () => {
      const settings = { fallRespawnY: -120, allowShiftLock: false, maxPlayers: 24, gravity: 12.5 };
      const smallId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'Small', manifestJson: VALID_MANIFEST({ experienceSettings: settings })
      }))).draft.id;
      const gotSmall = (await jsonOf<{ draft: DraftView }>(await apiReq(`/api/v1/games/drafts/${smallId}`, 'GET', ownerToken))).draft;
      expect(JSON.parse(gotSmall.manifestJson).experienceSettings).toMatchObject(settings);

      const bigId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'Big', manifestJson: VALID_MANIFEST({ experienceSettings: settings, padding: 'X'.repeat(70 * 1024) })
      }))).draft.id;
      const gotBig = (await jsonOf<{ draft: DraftView }>(await apiReq(`/api/v1/games/drafts/${bigId}`, 'GET', ownerToken))).draft;
      expect(JSON.parse(gotBig.manifestJson).experienceSettings).toMatchObject(settings);
    });

    it('T1-C-5: DraftCollabCore allows owner manifest_patch for experienceSettings and blocks viewer', () => {
      const core = new DraftCollabCore(VALID_MANIFEST());
      const owner: CollaboratorPresence = { userId: 'o1', username: 'Owner', role: 'owner', joinedAt: 1 };
      const viewer: CollaboratorPresence = { userId: 'v1', username: 'Viewer', role: 'viewer', joinedAt: 2 };
      expect(core.applyOp({ kind: 'manifest_patch', fields: { experienceSettings: { gravity: 7.5 } } }, viewer).ok).toBe(false);
      expect(core.applyOp({ kind: 'manifest_patch', fields: { experienceSettings: { gravity: 7.5 } } }, owner).ok).toBe(true);
      expect(JSON.parse(core.serializeManifest()).experienceSettings.gravity).toBe(7.5);
    });
  });

  describe('Tier 2: Edge, Error & Boundary Cases', () => {
    it('T2-C-1: Unauthenticated (401) and non-owner (403) guards protect drafts and publish', async () => {
      expect((await apiReq('/api/v1/games/drafts', 'POST', undefined, { title: 'A', manifestJson: VALID_MANIFEST() })).status).toBe(401);
      const draftId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: 'OwnerDraft', manifestJson: VALID_MANIFEST() }))).draft.id;
      expect((await apiReq(`/api/v1/games/drafts/${draftId}`, 'GET', outsiderToken)).status).toBe(403);
      expect((await apiReq(`/api/v1/games/drafts/${draftId}`, 'DELETE', outsiderToken)).status).toBe(403);
      const gameId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'OwnerGame' }))).game.id;
      expect((await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', outsiderToken, {
        versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1', manifestJson: VALID_MANIFEST()
      })).status).toBe(403);
    });

    it('T2-C-2: Invalid title, malformed JSON, or missing versionNumber return 400 without mutating live version', async () => {
      expect((await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: '', manifestJson: '{}' })).status).toBe(400);
      expect((await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: 'X', manifestJson: '{bad' })).status).toBe(400);
      const gameId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'G' }))).game.id;
      expect((await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', ownerToken, {
        versionNumber: '', bundleUrl: 'https://cdn.test/1', manifestJson: VALID_MANIFEST()
      })).status).toBe(400);
      expect((await jsonOf<GameDetailView>(await apiReq(`/api/v1/games/${gameId}`, 'GET'))).game.currentVersionId).toBeNull();
    });

    it('T2-C-3: Autosave without gameId preserves linked gameId and publishVersion', async () => {
      const gameId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'AutoGame' }))).game.id;
      const d1 = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'AutoDraft', gameId, manifestJson: VALID_MANIFEST()
      }))).draft;
      const pub = await jsonOf<{ version: { id: string } }>(await apiReq(`/api/v1/games/${gameId}/publish`, 'POST', ownerToken, {
        versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1.0.0', manifestJson: VALID_MANIFEST(), draftId: d1.id
      }));
      const auto = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        id: d1.id, title: 'AutoDraft', manifestJson: VALID_MANIFEST(), isAutosave: true
      }))).draft;
      expect(auto.gameId).toBe(gameId);
      expect(auto.publishVersion).toBe('1.0.0');
      expect(auto.publishedVersionId).toBe(pub.version.id);
      expect(auto.saveVersion).toBe(2);
    });

    it('T2-C-4: Cross-draft isolation prevents Draft B edits/deletes from affecting Draft A', async () => {
      const dA = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'DraftA', manifestJson: VALID_MANIFEST({ experienceSettings: { gravity: 11 } }), gameVersion: '1.2.0'
      }))).draft;
      const dB = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, {
        title: 'DraftB', manifestJson: VALID_MANIFEST()
      }))).draft;
      await apiReq(`/api/v1/games/drafts/${dB.id}`, 'DELETE', ownerToken);
      const gotA = (await jsonOf<{ draft: DraftView }>(await apiReq(`/api/v1/games/drafts/${dA.id}`, 'GET', ownerToken))).draft;
      expect(gotA.gameVersion).toBe('1.2.0');
      expect(JSON.parse(gotA.manifestJson).experienceSettings.gravity).toBe(11);
    });

    it('T2-C-5: Publishing to nonexistent gameId returns 404 cleanly', async () => {
      const res = await apiReq('/api/v1/games/nonexistent-id/publish', 'POST', ownerToken, {
        versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1', manifestJson: VALID_MANIFEST()
      });
      expect(res.status).toBe(404);
    });
  });

  describe('Tier 3: Pairwise Combinations', () => {
    it('T3-C-1: Pairwise (inline <64KB vs R2 >64KB manifest x update) preserves saveVersion & experienceSettings', async () => {
      const small = VALID_MANIFEST({ experienceSettings: { gravity: 14 } });
      const large = VALID_MANIFEST({ experienceSettings: { gravity: 8.5 }, pad: 'Y'.repeat(70 * 1024) });
      const created = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: 'SizeMatrix', manifestJson: small }))).draft;
      const toR2 = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { id: created.id, title: 'SizeMatrix', manifestJson: large }))).draft;
      expect(toR2.saveVersion).toBe(2);
      expect(JSON.parse(toR2.manifestJson).experienceSettings.gravity).toBe(8.5);
      const back = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { id: created.id, title: 'SizeMatrix', manifestJson: small }))).draft;
      expect(back.saveVersion).toBe(3);
      expect(JSON.parse(back.manifestJson).experienceSettings.gravity).toBe(14);
    });

    it('T3-C-2: Pairwise (publish sequence 1.0.0 -> draft edits -> 1.1.0 -> draft edits) preserves invariants', async () => {
      const gId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'Seq' }))).game.id;
      const dId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: 'Seq', gameId: gId, manifestJson: VALID_MANIFEST(), gameVersion: '1.0.0' }))).draft.id;
      await apiReq(`/api/v1/games/${gId}/publish`, 'POST', ownerToken, { versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1', manifestJson: VALID_MANIFEST(), draftId: dId });
      await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { id: dId, title: 'Seq', gameId: gId, manifestJson: VALID_MANIFEST(), gameVersion: '1.1.0' });
      await apiReq(`/api/v1/games/${gId}/publish`, 'POST', ownerToken, { versionNumber: '1.1.0', bundleUrl: 'https://cdn.test/2', manifestJson: VALID_MANIFEST(), draftId: dId });
      const finalDraft = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { id: dId, title: 'Seq', gameId: gId, manifestJson: VALID_MANIFEST(), gameVersion: '1.2.0' }))).draft;
      expect(finalDraft.saveVersion).toBe(3);
      expect(finalDraft.publishVersion).toBe('1.1.0');
      expect((await jsonOf<GameDetailView>(await apiReq(`/api/v1/games/${gId}`, 'GET'))).versions).toHaveLength(2);
    });

    it('T3-C-3: Pairwise (actor role x endpoint mutation) enforces exact 200/201 vs 403 vs 401', async () => {
      const dId = (await jsonOf<{ draft: DraftView }>(await apiReq('/api/v1/games/drafts', 'POST', ownerToken, { title: 'AuthMatrix', manifestJson: VALID_MANIFEST() }))).draft.id;
      const gId = (await jsonOf<{ game: { id: string } }>(await apiReq('/api/v1/games', 'POST', ownerToken, { title: 'AuthGame' }))).game.id;
      const matrix: Array<[string | undefined, number, number, number]> = [[ownerToken, 200, 200, 200], [outsiderToken, 403, 403, 403], [undefined, 401, 401, 401]];
      for (const [tok, getE, postE, pubE] of matrix) {
        expect((await apiReq(`/api/v1/games/drafts/${dId}`, 'GET', tok)).status).toBe(getE);
        expect((await apiReq('/api/v1/games/drafts', 'POST', tok, { id: dId, title: 'AuthMatrix', manifestJson: VALID_MANIFEST() })).status).toBe(postE);
        expect((await apiReq(`/api/v1/games/${gId}/publish`, 'POST', tok, { versionNumber: '1.0.1', bundleUrl: 'https://cdn.test/x', manifestJson: VALID_MANIFEST() })).status).toBe(pubE);
      }
    });
  });
});
