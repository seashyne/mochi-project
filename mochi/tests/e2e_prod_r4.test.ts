// Opaque-box E2E tests (Tiers 1-3) for R4 (Client & Runtime):
// Experience Settings, Dedicated Inline Publish Page, and Separate Save/Game/Publish Versioning.

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { I18nProvider } from '../src/i18n/context';
import { ApiClient, ApiClientError } from '../src/api/client';
import { StudioDraftsApi } from '../src/api/studioDrafts';
import { GamesApi } from '../src/api/games';
import { DEFAULT_EXPERIENCE_SETTINGS, EXPERIENCE_PHYSICS_PRESETS, normalizeExperienceSettings } from '../src/engine/studio/experienceSettings';
import { ExperienceSettingsModal } from '../src/components/studio/shell/ExperienceSettingsModal';
import { StudioViewport } from '../src/pages/studio/StudioViewport';
import { StudioRibbon } from '../src/components/studio/shell/StudioRibbon';
import { deleteLocalProject, getLocalProject, recordPublishedRelease, saveLocalProject, saveProjectSnapshot } from '../src/engine/studio/projectFileStore';
import { parseStudioArchiveJson } from '../src/pages/studio/studioArchiveIo';
import { buildPublishManifest } from '../src/engine/package/publishWorld';
import { applyExperienceSettingsToRuntime } from '../src/engine/runtime/playtestHelpers';
import { attachWorld } from '../src/engine/scene/attachWorld';
import { resolvePlayableGameDetails } from '../src/components/player/playWorldLoader';
import { PhysicsWorld } from '../src/engine/physics';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { makeArchive, makePlaytestRig, makeProdPart, makeViewportProps, mockJsonResponse, plain, ribbonActions, withMockFetchAsync } from './e2e_prod_helpers';

describe('E2E Production R4 (Client & Runtime): Settings, Publish Page & Separate Versioning', () => {
  const createdIds: string[] = [];

  afterEach(async () => {
    while (createdIds.length > 0) await deleteLocalProject(createdIds.pop()!);
  });

  describe('Tier 1: Core Functional Requirements', () => {
    it('T1-R4-1: ExperienceSettings normalizes bounds and ExperienceSettingsModal renders all 6 category tabs', () => {
      const clean = normalizeExperienceSettings({
        gravity: 999, walkSpeed: 1, jumpPower: 99, maxPlayers: 200,
        fallRespawnY: -999, respawnTimeSec: 99, cameraMinZoom: 8, cameraMaxZoom: 4
      });
      expect(clean).toMatchObject({ gravity: 40, walkSpeed: 3, jumpPower: 24, maxPlayers: 60, fallRespawnY: -200, respawnTimeSec: 10 });
      expect(clean.cameraMaxZoom).toBeGreaterThanOrEqual(clean.cameraMinZoom + 1);

      const html = renderToString(React.createElement(ExperienceSettingsModal, {
        open: true, onClose: vi.fn(), title: 'R4', slug: 'r4', versionNumber: '1.0.0',
        description: '', settings: DEFAULT_EXPERIENCE_SETTINGS, onUpdateMeta: vi.fn(), onChange: vi.fn(), onReset: vi.fn()
      }));
      for (const tab of ['basic', 'permissions', 'world', 'avatar', 'security', 'monetization']) {
        expect(html).toContain(`data-testid="exp-settings-tab-${tab}"`);
      }
      expect(html).toContain('data-testid="exp-settings-save-btn"');
    });

    it('T1-R4-2: .mochi archive and StudioDraftsApi.save serialize experienceSettings cleanly', async () => {
      const custom = normalizeExperienceSettings({
        fallRespawnY: -120, allowShiftLock: false, gravity: 6.5, voiceChatEnabled: true
      });
      const parsed = parseStudioArchiveJson(JSON.stringify(makeArchive({ experienceSettings: custom })));
      expect(parsed?.experienceSettings).toMatchObject({ fallRespawnY: -120, allowShiftLock: false, gravity: 6.5, voiceChatEnabled: true });

      let capturedBody = '';
      const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        capturedBody = String(init?.body ?? '');
        return mockJsonResponse({ draft: { id: 'd1', title: 'R4', manifestJson: '{}' } }, 201);
      }) as unknown as typeof fetch;

      await withMockFetchAsync(mockFetch, async () => {
        const api = new StudioDraftsApi(new ApiClient({ baseUrl: 'https://api.test' }));
        await api.save({ title: 'R4', objects: [makeProdPart('p1')], scriptCode: '', experienceSettings: custom }, 'tok_1');
      });

      const sent = JSON.parse(capturedBody) as { manifestJson: string };
      expect((JSON.parse(sent.manifestJson) as { experienceSettings?: { fallRespawnY?: number } }).experienceSettings?.fallRespawnY).toBe(-120);
    });

    it('T1-R4-3: StudioViewport view="publish" renders dedicated inline page without modal overlay', () => {
      const html = plain(renderToString(React.createElement(I18nProvider, {
        initialLocale: 'en',
        children: React.createElement(StudioViewport, makeViewportProps({ view: 'publish' }))
      })));
      expect(html).not.toContain('role="dialog"');
      expect(html).not.toContain('aria-modal="true"');
      expect(html).not.toContain('fixed inset-0');
      expect(html).toContain('class="hidden"');
      expect(html).toContain('Save Version');
      expect(html).toContain('Publish');
      const ribbonHtml = renderToString(React.createElement(StudioRibbon, { activeTab: 'publish', onTab: vi.fn(), actions: ribbonActions() }));
      expect(ribbonHtml).toContain('data-testid="studio-ribbon-tab-publish"');
    });

    it('T1-R4-4: Local project tracks saveVersion, gameVersion, and publishVersion independently', async () => {
      const id = `proj_r4_${Date.now()}`;
      createdIds.push(id);
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.0.0' }) });
      await saveProjectSnapshot(id, 'Checkpoint 1', makeArchive({ versionNumber: '1.0.0' }));
      await recordPublishedRelease(id, '1.0.0', 'Initial launch', makeArchive({ versionNumber: '1.0.0' }), {
        gameId: 'g_r4_1',
        publishedVersionId: 'ver_1_0_0'
      });
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.1.0' }) });

      const stored = await getLocalProject(id);
      expect(typeof stored?.saveVersion).toBe('number');
      expect(Number(stored?.saveVersion)).toBeGreaterThanOrEqual(3);
      expect(stored?.gameVersion).toBe('1.1.0');
      expect(stored?.publishVersion).toBe('1.0.0');
      expect(stored?.publishedVersionId).toBe('ver_1_0_0');
      expect(stored?.gameId).toBe('g_r4_1');
    });

    it('T1-R4-5: Playtest and Published attachWorld/resolvePlayableGameDetails apply experienceSettings', async () => {
      const { physics, controller, followCamera } = makePlaytestRig();
      const lowGrav = EXPERIENCE_PHYSICS_PRESETS.find((p) => p.id === 'low_gravity')!;
      const settings = normalizeExperienceSettings({ ...lowGrav.patch, cameraMode: 'lock_first_person', fallRespawnY: -120, allowShiftLock: false });
      applyExperienceSettingsToRuntime({ settings, physics, controller, followCamera });
      expect(physics.gravity.y).toBeCloseTo(-6.5, 4);
      expect(controller.getJumpVelocity()).toBeCloseTo(10.0, 4);
      expect(followCamera.maxRadius).toBeLessThanOrEqual(0.8);

      const manifest = await buildPublishManifest({
        title: 'Pub', version: '1.0.0', objects: [makeProdPart('p1')],
        environment: STARTER_ENVIRONMENT, experienceSettings: settings
      });
      await withMockFetchAsync(async (url) => {
        if (new URL(String(url), 'https://api.test').pathname === '/api/v1/games/g_pub_settings') {
          return mockJsonResponse({
            game: { id: 'g_pub_settings', currentVersionId: 'ver_1' },
            versions: [{ id: 'ver_1', status: 'published', manifestJson: manifest }]
          });
        }
        return mockJsonResponse({ error: 'Not found' }, 404);
      }, async () => {
        const resolved = await resolvePlayableGameDetails({ id: 'g_pub_settings', slug: 'g-pub-settings', title: 'Pub' } as never);
        const parsed = JSON.parse(resolved.manifestJson ?? '{}') as { experienceSettings?: Record<string, unknown> };
        expect(parsed.experienceSettings).toMatchObject({ fallRespawnY: -120, allowShiftLock: false, cameraMode: 'lock_first_person' });
      });
      const pubPhysics = new PhysicsWorld();
      const att = attachWorld(new THREE.Scene(), manifest, pubPhysics);
      att.ready.catch(() => {});
      expect(pubPhysics.gravity.y).toBeCloseTo(-6.5, 4);
      att.dispose();
    });
  });

  describe('Tier 2: Edge, Error & Boundary Cases', () => {
    it('T2-R4-1: Null, malformed, and invalid JSON inputs fall back safely without throwing', () => {
      expect(normalizeExperienceSettings(null).gravity).toBe(DEFAULT_EXPERIENCE_SETTINGS.gravity);
      const zoomFix = normalizeExperienceSettings({ cameraMinZoom: 10, cameraMaxZoom: 6 });
      expect(zoomFix.cameraMaxZoom).toBeGreaterThanOrEqual(zoomFix.cameraMinZoom + 1);
      expect(parseStudioArchiveJson('{bad-json')).toBeNull();
    });

    it('T2-R4-2: Saving draft edits preserves publishedReleases/publishVersion and isolates live player manifest', async () => {
      const id = `proj_iso_${Date.now()}`;
      createdIds.push(id);
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.0.0', objects: [makeProdPart('live_v1')] }) });
      await recordPublishedRelease(id, '1.0.0', 'Release v1', makeArchive({ versionNumber: '1.0.0', objects: [makeProdPart('live_v1')] }), {
        gameId: 'g_live', publishedVersionId: 'ver_1'
      });
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.1.0', objects: [makeProdPart('draft_v2')] }) });
      const stored = await getLocalProject(id);
      expect(stored?.archive.objects.map((o) => o.id)).toEqual(['draft_v2']);
      expect(stored?.gameVersion).toBe('1.1.0');
      expect(stored?.publishVersion).toBe('1.0.0');
      expect(stored?.publishedReleases?.[0]?.versionNumber).toBe('1.0.0');
      expect(stored?.publishedReleases?.[0]?.archive.objects.map((o) => o.id)).toEqual(['live_v1']);
      const v1Manifest = JSON.stringify({
        objects: stored!.publishedReleases![0].archive.objects,
        version: stored!.publishedReleases![0].versionNumber
      });
      const calls: string[] = [];
      const mockFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const p = new URL(String(url), 'https://api.test').pathname;
        calls.push(`${init?.method ?? 'GET'} ${p}`);
        return mockJsonResponse({
          game: { id: 'g_live', currentVersionId: 'ver_1' },
          versions: [{ id: 'ver_1', status: 'published', manifestJson: v1Manifest }]
        });
      }) as unknown as typeof fetch;
      await withMockFetchAsync(mockFetch, async () => {
        const resolved = await resolvePlayableGameDetails({ id: 'g_live', slug: 'g-live', title: 'Live' } as never);
        expect(resolved.manifestJson).toBe(v1Manifest);
        expect(resolved.manifestJson).not.toContain('draft_v2');
      });
      expect(calls).toEqual(['GET /api/v1/games/g_live']);
    });

    it('T2-R4-3: Republishing a linked draft targets existing gameId without duplicate game creation', async () => {
      const calls: string[] = [];
      const mockFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${new URL(String(url), 'https://api.test').pathname}`);
        return mockJsonResponse({ version: { id: 'ver_2', versionNumber: '1.1.0' } }, 200);
      }) as unknown as typeof fetch;
      await withMockFetchAsync(mockFetch, async () => {
        const api = new GamesApi(new ApiClient({ baseUrl: 'https://api.test' }));
        const out = await api.publish('game_existing', { versionNumber: '1.1.0', bundleUrl: 'https://cdn.test/1.1.0', manifestJson: '{}' }, 'tok');
        expect(out.version.versionNumber).toBe('1.1.0');
      });
      expect(calls).toEqual(['POST /api/v1/games/game_existing/publish']);
    });

    it('T2-R4-4: Unauthenticated 401 publish throws ApiClientError and keeps local releases intact', async () => {
      const id = `proj_auth_${Date.now()}`;
      createdIds.push(id);
      await saveLocalProject({ id, archive: makeArchive() });
      const mockFetch = vi.fn(async () => mockJsonResponse({ error: 'Unauthorized' }, 401)) as unknown as typeof fetch;
      await withMockFetchAsync(mockFetch, async () => {
        const api = new GamesApi(new ApiClient({ baseUrl: 'https://api.test' }));
        await expect(api.publish('g1', { versionNumber: '1.0.0', bundleUrl: 'https://cdn.test/1', manifestJson: '{}' }))
          .rejects.toMatchObject({ status: 401, name: ApiClientError.name });
      });
      expect((await getLocalProject(id))?.publishedReleases ?? []).toHaveLength(0);
    });

    it('T2-R4-5: Chunked manifest v2 carries experienceSettings and loads chunk objects through attachWorld', async () => {
      const custom = normalizeExperienceSettings({ gravity: 7.2 });
      const chunkPart = makeProdPart('chunk_part_1');
      const chunkUrl = `https://cdn.test/c1_${Date.now()}.json`;
      const chunkPayload = { chunkId: 'c_0_0_0', objects: [chunkPart] };
      const mockFetch = vi.fn(async (url: RequestInfo | URL) => {
        const u = new URL(String(url), 'https://api.test');
        if (u.pathname.endsWith('/multipart/create')) {
          return mockJsonResponse({ existing: true, assetKey: 'k1', publicUrl: chunkUrl, sizeBytes: 512 });
        }
        if (u.href === chunkUrl) {
          return mockJsonResponse(chunkPayload);
        }
        return mockJsonResponse({ error: 'Not found' }, 404);
      }) as unknown as typeof fetch;
      await withMockFetchAsync(mockFetch, async () => {
        const manifest = await buildPublishManifest({
          title: 'Chunked', version: '2.0.0', objects: [chunkPart],
          experienceSettings: custom, forceChunked: true, token: 't'
        });
        const physics = new PhysicsWorld();
        const att = attachWorld(new THREE.Scene(), manifest, physics);
        await expect(att.ready).resolves.toEqual({ x: 0, y: 1, z: 0 });
        expect(physics.gravity.y).toBeCloseTo(-7.2, 2);
        expect(att.getObjects().map((o) => o.id)).toContain('chunk_part_1');
        att.dispose();
      });
    });
  });

  describe('Tier 3: Pairwise Combinations', () => {
    it('T3-R4-1: Pairwise (physics preset x camera mode) applies across Playtest & Published attachWorld', async () => {
      const presets = ['classic', 'arcade_obby', 'realistic', 'low_gravity'] as const;
      const cams = ['classic', 'lock_first_person', 'orbital'] as const;
      for (const pid of presets) {
        const preset = EXPERIENCE_PHYSICS_PRESETS.find((p) => p.id === pid)!;
        for (const cameraMode of cams) {
          const settings = normalizeExperienceSettings({ ...preset.patch, cameraMode });
          const { physics, controller, followCamera } = makePlaytestRig();
          applyExperienceSettingsToRuntime({ settings, physics, controller, followCamera });
          expect(physics.gravity.y).toBeCloseTo(-settings.gravity, 2);
          if (cameraMode === 'lock_first_person') expect(followCamera.maxRadius).toBeLessThanOrEqual(0.8);
          const m = await buildPublishManifest({ title: pid, version: '1.0.0', objects: [makeProdPart('p1')], experienceSettings: settings });
          const p2 = new PhysicsWorld();
          const att = attachWorld(new THREE.Scene(), m, p2);
          att.ready.catch(() => {});
          expect(p2.gravity.y).toBeCloseTo(-settings.gravity, 2);
          att.dispose();
        }
      }
    });

    it('T3-R4-2: Pairwise (draft state x save/bump/publish) preserves version separation invariants', async () => {
      const id = `proj_matrix_${Date.now()}`;
      createdIds.push(id);
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.0.0' }) });
      await recordPublishedRelease(id, '1.0.0', 'Release 1', makeArchive({ versionNumber: '1.0.0' }));
      await saveLocalProject({ id, archive: makeArchive({ versionNumber: '1.1.0' }) });
      const proj = await getLocalProject(id);
      expect(proj?.gameVersion).toBe('1.1.0');
      expect(proj?.publishVersion).toBe('1.0.0');
      expect(Number(proj?.saveVersion)).toBeGreaterThanOrEqual(2);
    });

    it('T3-R4-3: Pairwise (storage source x experienceSettings) maintains field parity across archive, draft, and publish', async () => {
      const settings = normalizeExperienceSettings({
        playability: 'friends', maxPlayers: 24, fallRespawnY: -95, respawnTimeSec: 5, allowShiftLock: false, textChatMode: 'bubble'
      });
      const archive = parseStudioArchiveJson(JSON.stringify(makeArchive({ experienceSettings: settings })))!;
      const published = JSON.parse(await buildPublishManifest({ title: 'Parity', version: '1.0.0', objects: [makeProdPart('p1')], experienceSettings: settings })) as { experienceSettings: typeof settings };
      expect(archive.experienceSettings).toEqual(published.experienceSettings);
    });
  });
});
