import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioDraftsApi, type StudioProjectDraft } from '../src/api/studioDrafts';
import { GamesApi } from '../src/api/games';
import type { ApiClient } from '../src/api/client';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import {
  DEFAULT_EXPERIENCE_SETTINGS,
  parseExperienceSettings
} from '../src/engine/studio/experienceSettings';
import {
  deleteProjectSnapshot,
  duplicateLocalProject,
  localProjectToDraft,
  mergeLocalAndCloudDrafts,
  recordPublishedRelease,
  saveLocalProject,
  saveProjectSnapshot
} from '../src/engine/studio/projectFileStore';
import { parseStudioArchiveJson } from '../src/pages/studio/studioArchiveIo';
import { buildPublishManifest } from '../src/engine/package/publishWorld';
import { assetsApi } from '../src/api/assets';

function installMemoryStorage() {
  const map = new Map<string, string>();
  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
      clear: () => map.clear(),
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      get length() { return map.size; }
    }
  };
}

function makeArchive(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Sky Obby',
    slug: 'sky-obby',
    versionNumber: '1.0.0',
    description: 'Parkour world',
    objects: [],
    scriptCode: 'print("hi")',
    environment: STARTER_ENVIRONMENT,
    experienceSettings: { ...DEFAULT_EXPERIENCE_SETTINGS, gravity: 15 },
    ...overrides
  };
}

describe('M4-2 Studio Versioning, Drafts & Package Contracts', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('StudioDraftsApi.save embeds normalized experienceSettings, separate versions, gameId, and legacy versionNumber', async () => {
    const postCalls: Array<{ url: string; body: Record<string, unknown>; opts: unknown }> = [];
    const mockClient = {
      post: vi.fn(async (url: string, body: Record<string, unknown>, opts: unknown) => {
        postCalls.push({ url, body, opts });
        return { draft: { id: 'd-1', ...body } };
      })
    } as unknown as ApiClient;

    const api = new StudioDraftsApi(mockClient);
    await api.save({
      id: 'd-1', title: 'Sky Obby', gameId: 'game-9', objects: [], scriptCode: 'print(1)',
      versionNumber: '1.2.0', saveVersion: 4, gameVersion: '1.2.0',
      publishVersion: '1.1.0', publishedVersionId: 'ver-110',
      experienceSettings: { ...DEFAULT_EXPERIENCE_SETTINGS, gravity: 99, maxPlayers: 200, allowShiftLock: false }
    }, 'tok-123');

    expect(postCalls).toHaveLength(1);
    const { url, body, opts } = postCalls[0];
    expect(url).toBe('/api/v1/games/drafts');
    expect(opts).toEqual({ headers: { Authorization: 'Bearer tok-123' } });
    expect(body.saveVersion).toBe(4);
    expect(body.gameVersion).toBe('1.2.0');
    expect(body.publishVersion).toBe('1.1.0');
    expect(body.publishedVersionId).toBe('ver-110');
    expect(body.gameId).toBe('game-9');
    expect(body.versionNumber).toBe('1.2.0');

    const manifest = JSON.parse(String(body.manifestJson));
    expect(manifest.version).toBe('1.2.0');
    expect(manifest.saveVersion).toBe(4);
    expect(manifest.gameVersion).toBe('1.2.0');
    expect(manifest.publishVersion).toBe('1.1.0');
    expect(manifest.publishedVersionId).toBe('ver-110');
    expect(manifest.gameId).toBe('game-9');
    expect(manifest.experienceSettings.gravity).toBe(40);
    expect(manifest.experienceSettings.maxPlayers).toBe(60);
    expect(manifest.experienceSettings.allowShiftLock).toBe(false);
  });

  it('GamesApi.get sends Bearer token, update calls PATCH, and publish returns version + game', async () => {
    const getMock = vi.fn(async () => ({ game: { id: 'g1' }, versions: [] }));
    const patchMock = vi.fn(async () => ({ game: { id: 'g1', playability: 'friends' } }));
    const postMock = vi.fn(async () => ({
      version: { id: 'v2', versionNumber: '2.0.0' },
      game: { id: 'g1', currentVersionId: 'v2' }
    }));
    const api = new GamesApi({
      get: getMock,
      patch: patchMock,
      post: postMock
    } as unknown as ApiClient);

    await api.get('g1', 'tok-abc');
    expect(getMock).toHaveBeenCalledWith('/api/v1/games/g1', {
      headers: { Authorization: 'Bearer tok-abc' }
    });
    await api.get('g1');
    expect(getMock).toHaveBeenCalledWith('/api/v1/games/g1', undefined);

    await api.update('g1', { playability: 'friends', maxPlayers: 20 }, 'tok-abc');
    expect(patchMock).toHaveBeenCalledWith(
      '/api/v1/games/g1',
      { playability: 'friends', maxPlayers: 20 },
      { headers: { Authorization: 'Bearer tok-abc' } }
    );

    const pub = await api.publish(
      'g1',
      { versionNumber: '2.0.0', bundleUrl: 'https://cdn/b.json', manifestJson: '{}', draftId: 'd-1' },
      'tok-abc'
    );
    expect(pub.version.id).toBe('v2');
    expect(pub.game?.currentVersionId).toBe('v2');

    await api.recordPlay('g1', 'tok-abc');
    expect(postMock).toHaveBeenCalledWith('/api/v1/games/g1/play', {}, { headers: { Authorization: 'Bearer tok-abc' } });
    await api.recordPlay('g1');
    expect(postMock).toHaveBeenCalledWith('/api/v1/games/g1/play', {}, undefined);
  });

  it('projectFileStore maintains monotonic saveVersion, isolates publish metadata, and resets on duplicate', async () => {
    const p1 = await saveLocalProject({
      id: 'proj-1',
      archive: makeArchive({
        gameVersion: '1.0.0',
        publishVersion: '0.9.0',
        publishedVersionId: 'ver-09',
        gameId: 'game-42'
      })
    });
    expect(p1.saveVersion).toBe(1);
    expect(p1.gameId).toBe('game-42');

    // Subsequent save without gameId/publishVersion preserves them and bumps saveVersion
    const p2 = await saveLocalProject({
      id: 'proj-1',
      archive: makeArchive({ gameVersion: '1.1.0' })
    });
    expect(p2.saveVersion).toBe(2);
    expect(p2.gameVersion).toBe('1.1.0');
    expect(p2.publishVersion).toBe('0.9.0');
    expect(p2.publishedVersionId).toBe('ver-09');
    expect(p2.gameId).toBe('game-42');

    // Snapshot bumps saveVersion and preserves gameId/publishVersion
    const p3 = await saveProjectSnapshot('proj-1', 'Checkpoint A', makeArchive({ gameVersion: '1.1.0' }));
    expect(p3.saveVersion).toBe(3);
    expect(p3.snapshots?.[0]?.saveVersion).toBe(3);
    expect(p3.snapshots?.[0]?.archive.gameId).toBe('game-42');
    expect(p3.snapshots?.[0]?.archive.gameVersion).toBe('1.1.0');
    expect(p3.snapshots?.[0]?.archive.versionNumber).toBe('1.1.0');

    // Delete snapshot must NOT bump saveVersion
    const p4 = await deleteProjectSnapshot('proj-1', p3.snapshots![0].id);
    expect(p4?.saveVersion).toBe(3);

    // recordPublishedRelease 5th meta arg updates & trims IDs without bumping saveVersion
    const p5 = await recordPublishedRelease(
      'proj-1', '1.1.0', 'Release 1.1', makeArchive(),
      { gameId: '  game-99  ', publishedVersionId: '  ver-11  ' }
    );
    expect(p5.saveVersion).toBe(3);
    expect(p5.publishVersion).toBe('1.1.0');
    expect(p5.publishedVersionId).toBe('ver-11');
    expect(p5.gameId).toBe('game-99');
    expect(p5.publishedReleases?.[0]?.gameId).toBe('game-99');
    expect(p5.publishedReleases?.[0]?.publishedVersionId).toBe('ver-11');

    // duplicateLocalProject resets saveVersion/publishVersion/publishedVersionId/gameId/snapshots
    const dup = await duplicateLocalProject('proj-1', 'proj-dup');
    expect(dup?.saveVersion).toBe(1);
    expect(dup?.publishVersion).toBeNull();
    expect(dup?.publishedVersionId).toBeNull();
    expect(dup?.gameId).toBeNull();
    expect(dup?.snapshots).toEqual([]);
  });

  it('localProjectToDraft and mergeLocalAndCloudDrafts preserve gameId and max saveVersion when local is newer', async () => {
    const local = await saveLocalProject({
      id: 'shared-1',
      archive: makeArchive({
        saveVersion: 7,
        gameVersion: '2.0.0',
        publishVersion: '1.0.0',
        publishedVersionId: 'v-local',
        gameId: null
      })
    });
    const draft = localProjectToDraft(local);
    expect(draft.saveVersion).toBe(7);
    expect(draft.gameVersion).toBe('2.0.0');
    expect(draft.publishVersion).toBe('1.0.0');
    expect(draft.experienceSettings?.gravity).toBe(15);

    const cloudDraft: StudioProjectDraft = {
      id: 'shared-1',
      creatorId: 'user-1',
      gameId: 'cloud-game-7',
      title: 'Sky Obby Cloud',
      description: null,
      slug: 'sky-obby',
      manifestJson: JSON.stringify({ objects: [], experienceSettings: { gravity: 12 } }),
      versionNumber: '1.5.0',
      saveVersion: 5,
      gameVersion: '1.5.0',
      publishVersion: '1.5.0',
      publishedVersionId: 'v-cloud',
      isAutosave: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    };

    const merged = mergeLocalAndCloudDrafts([local], [cloudDraft]);
    expect(merged).toHaveLength(1);
    expect(merged[0].storageSource).toBe('synced');
    expect(merged[0].saveVersion).toBe(7);
    expect(merged[0].gameVersion).toBe('2.0.0');
    expect(merged[0].gameId).toBe('cloud-game-7');
    expect(merged[0].publishVersion).toBe('1.5.0');
    expect(merged[0].publishedVersionId).toBe('v-cloud');
  });

  it('parseStudioArchiveJson, parseExperienceSettings, and chunked v2 manifest normalize version fields', async () => {
    const archive = parseStudioArchiveJson(
      JSON.stringify({
        title: 'Test',
        objects: [],
        versionNumber: '0.5.0',
        gameVersion: '2.3.0',
        saveVersion: 9.8,
        publishVersion: ' 2.2.0 ',
        publishedVersionId: '  ',
        gameId: ' g-22 ',
        experienceSettings: { gravity: -10, playableDevices: { desktop: false } }
      })
    );
    expect(archive).not.toBeNull();
    expect(archive?.gameVersion).toBe('2.3.0');
    expect(archive?.saveVersion).toBe(9);
    expect(archive?.publishVersion).toBe('2.2.0');
    expect(archive?.publishedVersionId).toBeNull();
    expect(archive?.gameId).toBe('g-22');
    expect(archive?.experienceSettings?.gravity).toBe(4);
    expect(archive?.experienceSettings?.playableDevices.desktop).toBe(false);
    expect(archive?.experienceSettings?.playableDevices.mobile).toBe(true);

    const fromStr = parseExperienceSettings('{"walkSpeed":100,"textChatMode":"invalid"}');
    expect(fromStr.walkSpeed).toBe(24);
    expect(fromStr.textChatMode).toBe('both');
    expect(parseExperienceSettings('{bad').gravity).toBe(DEFAULT_EXPERIENCE_SETTINGS.gravity);

    const uploadSpy = vi.spyOn(assetsApi, 'uploadBlob').mockResolvedValue({
      assetKey: 'k1',
      publicUrl: 'https://assets.example/c.json',
      sha256: 'a'.repeat(64),
      sizeBytes: 128
    } as never);
    const v2Json = await buildPublishManifest({
      title: 'Chunked',
      version: '2.0.0',
      saveVersion: 12,
      gameVersion: '2.1.0',
      objects: [{
        id: 'p1', name: 'Floor', type: 'block',
        position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 10, y: 1, z: 10 }, color: '#fff'
      }],
      experienceSettings: { ...DEFAULT_EXPERIENCE_SETTINGS, gravity: 9.8 },
      forceChunked: true
    });
    uploadSpy.mockRestore();
    const v2 = JSON.parse(v2Json);
    expect(v2.manifestVersion).toBe('2.0');
    expect(v2.saveVersion).toBe(12);
    expect(v2.gameVersion).toBe('2.1.0');
    expect(v2.experienceSettings.gravity).toBe(9.8);
  });
});
