// M4-3 unit & integration tests for useStudioVersioning, useStudioPublish (gameId reuse),
// and useStudioSavePublish (experienceSettings & version metadata persistence).

import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gamesApi } from '../src/api/games';
import { studioDraftsApi } from '../src/api/studioDrafts';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { normalizeExperienceSettings } from '../src/engine/studio/experienceSettings';
import { deleteLocalProject, getLocalProject } from '../src/engine/studio/projectFileStore';
import { en } from '../src/i18n/locales/en';
import { useStudioPublish } from '../src/components/studio/useStudioPublish';
import { useStudioSavePublish } from '../src/pages/studio/useStudioSavePublish';
import { extractVersionMeta, useStudioVersioning } from '../src/pages/studio/useStudioVersioning';
import { makeProdPart } from './e2e_prod_helpers';

function captureHook<T>(useHook: () => T): T {
  let result!: T;
  const Harness: React.FC = () => {
    result = useHook();
    return React.createElement('div');
  };
  renderToString(React.createElement(Harness));
  return result;
}

describe('M4-3 Versioning, Publish & Save Hooks', () => {
  const createdIds: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (createdIds.length > 0) {
      await deleteLocalProject(createdIds.pop()!);
    }
  });

  it('useStudioVersioning initializes 3-track defaults and extractVersionMeta normalizes fields', () => {
    const v = captureHook(() => useStudioVersioning());
    expect(v.saveVersion).toBe(1);
    expect(v.gameVersion).toBe('1.0.0');
    expect(v.publishVersion).toBeNull();
    expect(v.publishedVersionId).toBeNull();
    expect(v.gameId).toBeNull();
    expect(v.changelog).toBe('');

    expect(
      extractVersionMeta({
        saveVersion: 4,
        versionNumber: '1.2.0',
        publishVersion: '1.1.0',
        publishedVersionId: 'ver_110',
        gameId: 'g_42'
      })
    ).toEqual({
      saveVersion: 4,
      gameVersion: '1.2.0',
      publishVersion: '1.1.0',
      publishedVersionId: 'ver_110',
      gameId: 'g_42'
    });
  });

  it('useStudioPublish creates once when gameId is null and reuses gameId on republish', async () => {
    const onGamePublished = vi.fn();
    const createSpy = vi.spyOn(gamesApi, 'create').mockResolvedValue({
      game: {
        id: 'game_new_1', slug: 'cyber-obby', title: 'Cyber Obby', description: 'Fun obby',
        creatorId: 'u_1', thumbnailUrl: null, status: 'draft', currentVersionId: null,
        playCount: 0, createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
      }
    });
    const publishSpy = vi.spyOn(gamesApi, 'publish').mockResolvedValue({
      version: {
        id: 'ver_100', gameId: 'game_new_1', versionNumber: '1.0.0', changelog: 'Launch notes',
        bundleUrl: 'https://game.lenout.com/games/cyber-obby', manifestJson: '{}',
        status: 'published', publishedAt: '2026-12-06T00:01:00Z', createdAt: '2026-12-06T00:01:00Z'
      }
    });

    const pubApi = captureHook(() => useStudioPublish(en, onGamePublished));
    const customSettings = normalizeExperienceSettings({
      playability: 'friends', maxPlayers: 24, genre: 'Obby & Parkour', allowPrivateServers: false
    });

    const firstRes = await pubApi.publish({
      title: 'Cyber Obby', slug: 'cyber-obby', versionNumber: '1.0.0', gameVersion: '1.0.0',
      saveVersion: 3, gameId: null, draftId: 'draft_1', changelog: 'Launch notes',
      description: 'Fun obby', objects: [makeProdPart('p1')], scriptCode: '',
      environment: STARTER_ENVIRONMENT, experienceSettings: customSettings, token: 'tok_1', userId: 'u_1'
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ playability: 'friends', maxPlayers: 24, genre: 'Obby & Parkour', allowPrivateServers: false }),
      'tok_1'
    );
    expect(publishSpy).toHaveBeenCalledWith(
      'game_new_1',
      expect.objectContaining({ versionNumber: '1.0.0', changelog: 'Launch notes', draftId: 'draft_1', playability: 'friends', maxPlayers: 24 }),
      'tok_1'
    );
    const sentManifest = JSON.parse(publishSpy.mock.calls[0][1].manifestJson) as { saveVersion?: number; gameVersion?: string };
    expect(sentManifest.saveVersion).toBe(3);
    expect(sentManifest.gameVersion).toBe('1.0.0');
    expect(firstRes).toMatchObject({ gameId: 'game_new_1', publishVersion: '1.0.0', publishedVersionId: 'ver_100' });

    publishSpy.mockResolvedValueOnce({
      version: {
        id: 'ver_101', gameId: 'game_new_1', versionNumber: '1.0.1', changelog: 'Patch fix',
        bundleUrl: 'https://game.lenout.com/games/cyber-obby', manifestJson: '{}',
        status: 'published', publishedAt: '2026-12-06T00:02:00Z', createdAt: '2026-12-06T00:02:00Z'
      }
    });
    const secondRes = await pubApi.publish({
      title: 'Cyber Obby', slug: 'cyber-obby', versionNumber: '1.0.1', gameVersion: '1.0.1',
      saveVersion: 4, gameId: 'game_new_1', draftId: 'draft_1', changelog: 'Patch fix',
      description: 'Fun obby', objects: [makeProdPart('p1')], scriptCode: '',
      environment: STARTER_ENVIRONMENT, experienceSettings: customSettings, token: 'tok_1', userId: 'u_1'
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(publishSpy).toHaveBeenLastCalledWith(
      'game_new_1',
      expect.objectContaining({ versionNumber: '1.0.1', changelog: 'Patch fix', draftId: 'draft_1' }),
      'tok_1'
    );
    expect(secondRes).toMatchObject({ gameId: 'game_new_1', publishVersion: '1.0.1', publishedVersionId: 'ver_101' });
  });

  it('useStudioSavePublish persists experienceSettings & version metadata and links publish without extra draft save', async () => {
    const projectId = `m43_save_${Date.now()}`;
    createdIds.push(projectId);
    const customSettings = normalizeExperienceSettings({ fallRespawnY: -135, gravity: 7.5 });
    const applyVersionMeta = vi.fn();
    const recordPublishSuccess = vi.fn();
    const markSaved = vi.fn();

    const draftSaveSpy = vi.spyOn(studioDraftsApi, 'save').mockResolvedValue({
      draft: {
        id: projectId, creatorId: 'u_1', gameId: null, title: 'Save World', description: null,
        slug: 'save-world', manifestJson: '{}', versionNumber: '1.2.0', saveVersion: 2,
        gameVersion: '1.2.0', publishVersion: null, publishedVersionId: null,
        experienceSettings: customSettings, isAutosave: false,
        createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
      }
    });

    const publishMock = vi.fn().mockResolvedValue({
      gameId: 'g_linked_99', publishVersion: '1.2.0', publishedVersionId: 'ver_linked_99', game: { id: 'g_linked_99' }
    });

    const api = captureHook(() =>
      useStudioSavePublish({
        token: 'tok_1', userId: 'u_1', activeMapId: projectId, draftId: projectId, isDirty: false,
        setDraftId: vi.fn(), setLastSavedAt: vi.fn(), setIsSaving: vi.fn(),
        applyVersionMeta, recordPublishSuccess,
        serverManifest: { serverScripts: [], remoteEvents: [], replaceManifest: vi.fn() } as never,
        log: { logs: [], push: vi.fn(), clear: vi.fn() }, markSaved, isTeamLive: false, saveToTeam: vi.fn(),
        publish: publishMock, setPublishError: vi.fn(),
        target: {
          title: 'Save World', slug: 'save-world', description: 'World desc', versionNumber: '1.2.0',
          saveVersion: 1, gameVersion: '1.2.0', publishVersion: null, publishedVersionId: null, gameId: null,
          changelog: 'Added checkpoint', objects: [makeProdPart('p1')], scriptCode: '',
          environment: STARTER_ENVIRONMENT, experienceSettings: customSettings, animations: [], animationStateMachine: null
        }
      })
    );

    await api.saveDraft();
    expect(draftSaveSpy).toHaveBeenCalledTimes(1);
    expect(draftSaveSpy.mock.calls[0][0]).toMatchObject({
      id: projectId, experienceSettings: customSettings, gameVersion: '1.2.0', saveVersion: 1
    });
    expect(applyVersionMeta).toHaveBeenCalledWith(expect.objectContaining({ saveVersion: 2, gameVersion: '1.2.0' }));

    await api.submitPublish({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({ gameVersion: '1.2.0', draftId: projectId, changelog: 'Added checkpoint', experienceSettings: customSettings })
    );
    expect(recordPublishSuccess).toHaveBeenCalledWith({
      gameId: 'g_linked_99', publishVersion: '1.2.0', publishedVersionId: 'ver_linked_99'
    });
    expect(draftSaveSpy).toHaveBeenCalledTimes(1);

    const localAfter = await getLocalProject(projectId);
    expect(localAfter?.gameId).toBe('g_linked_99');
    expect(localAfter?.publishVersion).toBe('1.2.0');
    expect(localAfter?.publishedVersionId).toBe('ver_linked_99');

    const copyId = await api.saveAsCopy();
    expect(copyId).toBeTruthy();
    if (copyId) {
      createdIds.push(copyId);
      const copyProj = await getLocalProject(copyId);
      expect(copyProj?.saveVersion).toBe(1);
      expect(copyProj?.gameId).toBeNull();
      expect(copyProj?.publishVersion).toBeNull();
    }
  });

  it('useStudioPublish invokes onGameCreated immediately so retry reuses gameId after publish error', async () => {
    const onGameCreated = vi.fn();
    vi.spyOn(gamesApi, 'create').mockResolvedValue({
      game: {
        id: 'game_partial_7', slug: 'partial-world', title: 'Partial World', description: null,
        creatorId: 'u_1', thumbnailUrl: null, status: 'draft', currentVersionId: null,
        playCount: 0, createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
      }
    });
    vi.spyOn(gamesApi, 'publish').mockRejectedValue(new Error('network_blip'));

    const pubApi = captureHook(() => useStudioPublish(en, vi.fn()));
    const res = await pubApi.publish({
      title: 'Partial World', slug: 'partial-world', versionNumber: '1.0.0', gameVersion: '1.0.0',
      saveVersion: 1, gameId: null, description: '', objects: [makeProdPart('p1')], scriptCode: '',
      environment: STARTER_ENVIRONMENT, onGameCreated, token: 'tok_1', userId: 'u_1'
    });

    expect(res).toBeNull();
    expect(onGameCreated).toHaveBeenCalledTimes(1);
    expect(onGameCreated).toHaveBeenCalledWith('game_partial_7');
  });
});
