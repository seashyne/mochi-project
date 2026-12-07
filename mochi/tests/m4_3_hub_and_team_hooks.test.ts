// M4-3 unit & integration tests for useStudioHubProjects, useStudioPageOps,
// and useStudioTeamBridge draft/archive metadata hydration.

import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { studioDraftsApi, type StudioProjectDraft } from '../src/api/studioDrafts';
import { studioTeamApi } from '../src/api/studioTeam';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { DEFAULT_EXPERIENCE_SETTINGS, normalizeExperienceSettings } from '../src/engine/studio/experienceSettings';
import { deleteLocalProject, saveLocalProject } from '../src/engine/studio/projectFileStore';
import { useStudioHubProjects } from '../src/components/studio/useStudioHubProjects';
import { useStudioTeamBridge } from '../src/components/studio/team/useStudioTeamBridge';
import * as draftLoaderMod from '../src/components/studio/useStudioDraftLoader';
import { useStudioPageOps } from '../src/pages/studio/useStudioPageOps';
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

describe('M4-3 Hub, Team Bridge & Page Ops Hydration', () => {
  const createdIds: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (createdIds.length > 0) {
      await deleteLocalProject(createdIds.pop()!);
    }
  });

  it('useStudioHubProjects preserves experienceSettings & versions and resets duplicate metadata', async () => {
    const id = `m43_hub_${Date.now()}`;
    createdIds.push(id);
    const customSettings = normalizeExperienceSettings({ gravity: 8.5, maxPlayers: 12 });
    await saveLocalProject({
      id,
      archive: {
        title: 'Hub Proj', slug: 'hub-proj', versionNumber: '2.1.0', gameVersion: '2.1.0',
        saveVersion: 5, publishVersion: '2.0.0', publishedVersionId: 'ver_200', gameId: 'g_hub_1',
        description: 'Hub desc', objects: [makeProdPart('p1')], scriptCode: '',
        environment: STARTER_ENVIRONMENT, experienceSettings: customSettings
      }
    });

    vi.spyOn(studioDraftsApi, 'listMine').mockResolvedValue({ drafts: [], total: 0 });
    vi.spyOn(studioTeamApi, 'listShared').mockResolvedValue({ drafts: [], total: 0 });
    const draftSaveSpy = vi.spyOn(studioDraftsApi, 'save').mockResolvedValue({
      draft: {
        id: 'dup', creatorId: 'u_1', gameId: null, title: 'Hub Proj (Copy)', description: null,
        slug: 'hub-proj-copy', manifestJson: '{}', versionNumber: '2.1.0', isAutosave: false,
        createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
      }
    });

    const hub = captureHook(() => useStudioHubProjects({ token: 'tok_1' }));
    await hub.handleDuplicateDraft({
      id, creatorId: 'u_1', gameId: 'g_hub_1', title: 'Hub Proj', description: 'Hub desc', slug: 'hub-proj',
      manifestJson: JSON.stringify({ objects: [makeProdPart('p1')], scriptCode: '', environment: STARTER_ENVIRONMENT, experienceSettings: customSettings }),
      versionNumber: '2.1.0', saveVersion: 5, gameVersion: '2.1.0', publishVersion: '2.0.0', publishedVersionId: 'ver_200',
      experienceSettings: customSettings, isAutosave: false, createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
    });

    expect(draftSaveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: null, saveVersion: 1, gameVersion: '2.1.0', publishVersion: null,
        publishedVersionId: null, experienceSettings: customSettings
      }),
      'tok_1'
    );
  });

  it('useStudioPageOps applyArchive hydrates experienceSettings and all 5 versioning fields', () => {
    const setExperienceSettings = vi.fn();
    const applyVersionMeta = vi.fn();
    const setVersionNumber = vi.fn();
    const ops = captureHook(() =>
      useStudioPageOps({
        doc: {
          objects: [], selectedIds: [], isDirty: false, addObject: vi.fn(), deleteObjects: vi.fn(),
          duplicateObjects: vi.fn(), selectAll: vi.fn(), undo: vi.fn(), redo: vi.fn(), replaceObjects: vi.fn()
        } as never,
        animation: { clips: [], graph: null, replaceClips: vi.fn(), setGraph: vi.fn() } as never,
        serverManifest: { serverScripts: [], remoteEvents: [], replaceManifest: vi.fn() } as never,
        environment: STARTER_ENVIRONMENT, experienceSettings: DEFAULT_EXPERIENCE_SETTINGS,
        setExperienceSettings, updateEnvironment: vi.fn(), replaceEnvironment: vi.fn(),
        title: 'T', slug: 't', versionNumber: '1.0.0', description: '', scriptCode: '',
        setTitle: vi.fn(), setSlug: vi.fn(), setVersionNumber, setDescription: vi.fn(),
        applyVersionMeta, setScriptCode: vi.fn(), isPlaying: false, setIsPlaying: vi.fn(),
        setRibbonTab: vi.fn(), setActiveScriptTargetId: vi.fn(),
        saveDraft: async () => undefined, runLuaTest: async () => undefined, clearLogs: vi.fn(), logPush: vi.fn()
      })
    );

    const customSettings = normalizeExperienceSettings({ fallRespawnY: -88 });
    ops.applyArchive({
      title: 'Restored', slug: 'restored', versionNumber: '1.4.0', gameVersion: '1.4.0',
      saveVersion: 9, publishVersion: '1.3.0', publishedVersionId: 'ver_130', gameId: 'g_9',
      description: 'D', objects: [makeProdPart('p1')], scriptCode: 'print(1)',
      environment: STARTER_ENVIRONMENT, experienceSettings: customSettings
    });

    expect(setVersionNumber).toHaveBeenCalledWith('1.4.0');
    expect(applyVersionMeta).toHaveBeenCalledWith({
      saveVersion: 9, gameVersion: '1.4.0', publishVersion: '1.3.0', publishedVersionId: 'ver_130', gameId: 'g_9'
    });
    expect(setExperienceSettings).toHaveBeenCalledWith(customSettings);
  });

  it('useStudioTeamBridge hydrates saveVersion, gameVersion, publishVersion, publishedVersionId, gameId, and draft.experienceSettings', () => {
    let capturedOnLoaded: ((draft: StudioProjectDraft, manifest: Record<string, unknown>) => void) | null = null;
    vi.spyOn(draftLoaderMod, 'useStudioDraftLoader').mockImplementation(({ onLoaded }) => {
      capturedOnLoaded = onLoaded;
    });

    const applyVersionMeta = vi.fn();
    const replaceExperienceSettings = vi.fn();
    const setDraftId = vi.fn();
    const setTitle = vi.fn();

    captureHook(() =>
      useStudioTeamBridge({
        mapId: 'draft_team_1', token: 'tok_1', selfId: 'u_1',
        doc: { objects: [], selectedIds: [], replaceObjects: vi.fn(), applyRemoteObjects: vi.fn() } as never,
        scriptCode: '', environment: STARTER_ENVIRONMENT,
        setScriptCode: vi.fn(), setTitle, setSlug: vi.fn(), setDescription: vi.fn(),
        setDraftId, setLastSavedAt: vi.fn(), applyVersionMeta, replaceEnvironment: vi.fn(),
        replaceExperienceSettings, animations: [], animationStateMachine: null,
        serverManifest: { replaceManifest: vi.fn() } as never, markSaved: vi.fn()
      })
    );

    expect(capturedOnLoaded).toBeTruthy();
    const draftSettings = normalizeExperienceSettings({ gravity: 6.0, allowShiftLock: false });
    capturedOnLoaded!(
      {
        id: 'draft_team_1', creatorId: 'u_1', gameId: 'g_team_1', title: 'Team World',
        description: 'Desc', slug: 'team-world', manifestJson: '{}', versionNumber: '1.8.0',
        saveVersion: 14, gameVersion: '1.8.0', publishVersion: '1.7.0', publishedVersionId: 'ver_170',
        experienceSettings: draftSettings, isAutosave: false,
        createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z'
      },
      { objects: [makeProdPart('p1')], scriptCode: 'print(2)', environment: STARTER_ENVIRONMENT }
    );

    expect(setDraftId).toHaveBeenCalledWith('draft_team_1');
    expect(setTitle).toHaveBeenCalledWith('Team World');
    expect(applyVersionMeta).toHaveBeenCalledWith({
      saveVersion: 14, gameVersion: '1.8.0', publishVersion: '1.7.0', publishedVersionId: 'ver_170', gameId: 'g_team_1'
    });
    expect(replaceExperienceSettings).toHaveBeenCalledWith(draftSettings);
  });
});
