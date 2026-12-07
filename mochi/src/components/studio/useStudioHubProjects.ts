// Manages Studio Hub project lifecycle: loading merged Local + Cloud/Shared drafts,
// creating blank/template projects, importing `.mochi` files, renaming, duplicating,
// exporting `.mochi` archives, and deleting across both local disk/IndexedDB and Cloud.

import { useCallback, useEffect, useState } from 'react';
import { studioDraftsApi, type StudioProjectDraft } from '../../api/studioDrafts';
import { studioTeamApi } from '../../api/studioTeam';
import { STARTER_ENVIRONMENT, normalizeEnvironmentState } from '../../engine/environment/environmentTypes';
import { normalizeExperienceSettings } from '../../engine/studio/experienceSettings';
import { SKYBOX_PRESETS } from '../../engine/environment/skyboxPresets';
import {
  deleteLocalProject,
  duplicateLocalProject,
  getLocalProject,
  listLocalProjects,
  mergeLocalAndCloudDrafts,
  normalizeSaveVersion,
  normalizeSemver,
  renameLocalProject,
  saveLocalProject
} from '../../engine/studio/projectFileStore';
import type { StudioObject } from '../../engine/studio/types';
import {
  exportStudioProjectFile,
  importStudioProjectFile,
  slugifyProjectTitle,
  type StudioArchivePayload
} from '../../pages/studio/studioArchiveIo';
import { generateMapId } from '../../routes/studioRouting';
import { createStarterObjects } from './studioDefaults';
import type { StudioTemplateDefinition } from './templates/studioTemplates';

export type ProjectSourceFilter = 'all' | 'local' | 'cloud' | 'shared';

function extractArchiveFromDraft(draft: StudioProjectDraft): Omit<StudioArchivePayload, 'format'> {
  let manifest: Record<string, unknown> = {};
  try {
    manifest = JSON.parse(draft.manifestJson || '{}') as Record<string, unknown>;
  } catch {
    manifest = {};
  }
  const isValidSkybox = (id: string) => SKYBOX_PRESETS.some((p) => p.id === id);
  const gameVersion = normalizeSemver(
    draft.gameVersion ?? (typeof manifest.gameVersion === 'string' ? manifest.gameVersion : undefined) ?? draft.versionNumber,
    '1.0.0'
  );
  const saveVersion =
    draft.saveVersion !== undefined
      ? normalizeSaveVersion(draft.saveVersion, 1)
      : typeof manifest.saveVersion === 'number'
        ? normalizeSaveVersion(manifest.saveVersion, 1)
        : undefined;
  const publishVersion =
    draft.publishVersion !== undefined
      ? draft.publishVersion
      : typeof manifest.publishVersion === 'string'
        ? manifest.publishVersion
        : null;
  const publishedVersionId =
    draft.publishedVersionId !== undefined
      ? draft.publishedVersionId
      : typeof manifest.publishedVersionId === 'string'
        ? manifest.publishedVersionId
        : null;
  const gameId =
    draft.gameId !== undefined
      ? draft.gameId
      : typeof manifest.gameId === 'string'
        ? manifest.gameId
        : null;
  const rawExp = draft.experienceSettings ?? (manifest.experienceSettings as Record<string, unknown> | undefined);
  return {
    title: draft.title || 'Untitled Experience',
    slug: draft.slug || slugifyProjectTitle(draft.title || draft.id),
    versionNumber: gameVersion,
    gameVersion,
    ...(saveVersion !== undefined ? { saveVersion } : {}),
    publishVersion,
    publishedVersionId,
    gameId,
    description: draft.description || '',
    objects: Array.isArray(manifest.objects) ? (manifest.objects as StudioObject[]) : createStarterObjects(),
    scriptCode: typeof manifest.scriptCode === 'string' ? manifest.scriptCode : '',
    environment: normalizeEnvironmentState(manifest.environment, isValidSkybox),
    ...(rawExp ? { experienceSettings: normalizeExperienceSettings(rawExp) } : {}),
    serverScripts: Array.isArray(manifest.serverScripts) ? manifest.serverScripts : undefined,
    remoteEvents: Array.isArray(manifest.remoteEvents) ? manifest.remoteEvents : undefined,
    animations: Array.isArray(manifest.animations) ? (manifest.animations as StudioArchivePayload['animations']) : undefined,
    animationStateMachine: (manifest.animationStateMachine as StudioArchivePayload['animationStateMachine']) ?? undefined
  };
}

export function useStudioHubProjects(params: {
  token: string | null;
  onOpenMap?: (mapId: string) => void;
  onCreateBlank?: () => void;
  onCreateFromTemplate?: (template: StudioTemplateDefinition) => void;
}) {
  const { token, onOpenMap, onCreateBlank, onCreateFromTemplate } = params;
  const [drafts, setDrafts] = useState<StudioProjectDraft[]>([]);
  const [isLoadingDrafts, setIsLoadingDrafts] = useState(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchDrafts = useCallback(async () => {
    setIsLoadingDrafts(true);
    setDraftsError(null);
    try {
      const localProjects = await listLocalProjects().catch(() => []);
      if (!token) {
        setDrafts(mergeLocalAndCloudDrafts(localProjects, []));
        return;
      }
      const [owned, shared] = await Promise.all([
        studioDraftsApi.listMine(token).catch((err) => {
          setDraftsError(err instanceof Error ? err.message : 'Failed to retrieve cloud drafts');
          return { drafts: [], total: 0 };
        }),
        studioTeamApi.listShared(token).catch(() => ({ drafts: [], total: 0 }))
      ]);
      const own = (owned.drafts || []).map((draft) => ({ ...draft, accessRole: 'owner' as const }));
      setDrafts(mergeLocalAndCloudDrafts(localProjects, [...own, ...(shared.drafts || [])]));
    } finally {
      setIsLoadingDrafts(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchDrafts();
  }, [fetchDrafts]);

  const handleCreateBlank = useCallback(async () => {
    if (onCreateBlank) { onCreateBlank(); return; }
    setIsCreating(true);
    try {
      const mapId = generateMapId();
      const archive: Omit<StudioArchivePayload, 'format'> = {
        title: 'New Experience',
        slug: 'new-experience',
        versionNumber: '1.0.0',
        description: '',
        objects: createStarterObjects(),
        scriptCode: '-- New Blank Experience\nprint("Welcome to Mochi Studio")',
        environment: STARTER_ENVIRONMENT
      };
      await saveLocalProject({ id: mapId, archive });
      if (token) {
        await studioDraftsApi.save({
          id: mapId, title: archive.title, objects: archive.objects,
          environment: archive.environment, scriptCode: archive.scriptCode
        }, token).catch(() => undefined);
      }
      onOpenMap?.(mapId);
    } finally {
      setIsCreating(false);
    }
  }, [token, onCreateBlank, onOpenMap]);

  const handleUseTemplate = useCallback(async (template: StudioTemplateDefinition) => {
    if (onCreateFromTemplate) { onCreateFromTemplate(template); return; }
    setIsCreating(true);
    try {
      const mapId = generateMapId();
      const archive: Omit<StudioArchivePayload, 'format'> = {
        title: template.name,
        slug: slugifyProjectTitle(template.name),
        versionNumber: '1.0.0',
        description: template.description,
        objects: template.objects,
        scriptCode: template.scriptCode,
        environment: STARTER_ENVIRONMENT
      };
      await saveLocalProject({ id: mapId, archive });
      if (token) {
        await studioDraftsApi.save({
          id: mapId, title: template.name, description: template.description,
          objects: template.objects, scriptCode: template.scriptCode, environment: STARTER_ENVIRONMENT
        }, token).catch(() => undefined);
      }
      onOpenMap?.(mapId);
    } finally {
      setIsCreating(false);
    }
  }, [token, onCreateFromTemplate, onOpenMap]);

  const handleImportMochi = useCallback(async () => {
    setNotice(null);
    await importStudioProjectFile((loaded) => {
      const mapId = generateMapId();
      void saveLocalProject({ id: mapId, archive: loaded }).then(async () => {
        if (token) {
          await studioDraftsApi.save({
            id: mapId, title: loaded.title, slug: loaded.slug, description: loaded.description,
            gameId: loaded.gameId ?? null,
            objects: loaded.objects, scriptCode: loaded.scriptCode, environment: loaded.environment,
            experienceSettings: loaded.experienceSettings,
            serverScripts: loaded.serverScripts, remoteEvents: loaded.remoteEvents,
            animations: loaded.animations, animationStateMachine: loaded.animationStateMachine ?? undefined,
            versionNumber: loaded.versionNumber,
            saveVersion: loaded.saveVersion,
            gameVersion: loaded.gameVersion ?? loaded.versionNumber,
            publishVersion: loaded.publishVersion ?? null,
            publishedVersionId: loaded.publishedVersionId ?? null
          }, token).catch(() => undefined);
        }
        await fetchDrafts();
        onOpenMap?.(mapId);
      });
    }, (_lvl, _src, msg) => setNotice(msg));
  }, [token, fetchDrafts, onOpenMap]);

  const handleRenameDraft = useCallback(async (draft: StudioProjectDraft, nextTitle: string) => {
    const clean = nextTitle.trim();
    if (!clean) return;
    const local = await getLocalProject(draft.id);
    if (local) {
      await renameLocalProject(draft.id, clean);
    } else {
      const archive = extractArchiveFromDraft(draft);
      await saveLocalProject({ id: draft.id, archive: { ...archive, title: clean, slug: slugifyProjectTitle(clean) } });
    }
    if (token && draft.storageSource !== 'local') {
      const archive = extractArchiveFromDraft(draft);
      await studioDraftsApi.save({
        id: draft.id, title: clean, slug: slugifyProjectTitle(clean),
        description: archive.description, gameId: archive.gameId ?? null,
        objects: archive.objects, scriptCode: archive.scriptCode,
        environment: archive.environment, experienceSettings: archive.experienceSettings,
        versionNumber: archive.versionNumber, saveVersion: archive.saveVersion,
        gameVersion: archive.gameVersion ?? archive.versionNumber,
        publishVersion: archive.publishVersion ?? null,
        publishedVersionId: archive.publishedVersionId ?? null
      }, token).catch(() => undefined);
    }
    setNotice(`Renamed project to "${clean}"`);
    await fetchDrafts();
  }, [token, fetchDrafts]);

  const handleDuplicateDraft = useCallback(async (draft: StudioProjectDraft) => {
    const newId = generateMapId();
    const copied = await duplicateLocalProject(draft.id, newId);
    const archive = copied ? copied.archive : (() => {
      const base = extractArchiveFromDraft(draft);
      const copyTitle = `${base.title} (Copy)`;
      return {
        ...base,
        title: copyTitle,
        slug: slugifyProjectTitle(copyTitle),
        saveVersion: 1,
        publishVersion: null,
        publishedVersionId: null,
        gameId: null
      };
    })();
    if (!copied) await saveLocalProject({ id: newId, archive, incrementSaveVersion: false });
    if (token) {
      await studioDraftsApi.save({
        id: newId, title: archive.title, slug: archive.slug, description: archive.description,
        gameId: null,
        objects: archive.objects, scriptCode: archive.scriptCode, environment: archive.environment,
        experienceSettings: archive.experienceSettings,
        versionNumber: archive.versionNumber, saveVersion: 1,
        gameVersion: archive.gameVersion ?? archive.versionNumber,
        publishVersion: null, publishedVersionId: null
      }, token).catch(() => undefined);
    }
    setNotice(`Duplicated "${draft.title}"`);
    await fetchDrafts();
  }, [token, fetchDrafts]);

  const handleExportDraft = useCallback(async (draft: StudioProjectDraft) => {
    const local = await getLocalProject(draft.id);
    const archive = local ? local.archive : extractArchiveFromDraft(draft);
    await exportStudioProjectFile(archive, (_lvl, _src, msg) => setNotice(msg));
  }, []);

  const handleDeleteDraft = useCallback(async (draft: StudioProjectDraft) => {
    await deleteLocalProject(draft.id);
    if (token && draft.storageSource !== 'local') {
      await studioDraftsApi.delete(draft.id, token).catch(() => undefined);
    }
    setNotice(`Deleted "${draft.title}"`);
    await fetchDrafts();
  }, [token, fetchDrafts]);

  return {
    drafts, isLoadingDrafts, draftsError, isCreating, notice,
    fetchDrafts, handleCreateBlank, handleUseTemplate, handleImportMochi,
    handleRenameDraft, handleDuplicateDraft, handleExportDraft, handleDeleteDraft
  };
}
