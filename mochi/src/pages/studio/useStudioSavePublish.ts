// Unified Local + Cloud draft save, 30s crash-recovery autosave, and publish submission.
// Always persists to local project storage (Native Rust Disk / IndexedDB) immediately so
// Ctrl+S works offline and online, then syncs to Cloud Drafts when signed in.

import { useEffect, useRef, type FormEvent } from 'react';
import { studioDraftsApi } from '../../api/studioDrafts';
import type {
  StudioPublishInput,
  StudioPublishResult
} from '../../components/studio/useStudioPublish';
import type { ServerManifestController } from '../../components/studio/useServerManifest';
import type { StudioSystemLogApi } from '../../components/studio/shell/useStudioSystemLog';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import type { ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { AnimStateMachineDef } from '../../engine/animation/stateMachine';
import type { MochiAnimationClip } from '../../engine/animation/clip';
import type { StudioObject } from '../../engine/studio/types';
import {
  getProjectStorageLabel,
  recordPublishedRelease,
  saveLocalProject,
  saveProjectSnapshot
} from '../../engine/studio/projectFileStore';
import { generateMapId } from '../../routes/studioRouting';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { slugifyProjectTitle, type StudioArchivePayload } from './studioArchiveIo';
import {
  extractVersionMeta,
  type StudioPublishSuccessMeta,
  type StudioVersionMetaPatch
} from './useStudioVersioning';

export interface StudioSaveTarget {
  title: string;
  slug: string;
  description: string;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  groupId?: string | null;
  changelog?: string;
  objects: StudioObject[];
  scriptCode: string;
  environment: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  animations: MochiAnimationClip[];
  animationStateMachine: AnimStateMachineDef | null;
}

export interface UseStudioSavePublishInput {
  token: string | null;
  userId: string | null;
  activeMapId: string | null;
  draftId: string | null;
  isDirty?: boolean;
  setDraftId: (id: string | null) => void;
  setLastSavedAt: (at: string | null) => void;
  setIsSaving: (saving: boolean) => void;
  applyVersionMeta?: (meta: StudioVersionMetaPatch) => void;
  recordPublishSuccess?: (res: StudioPublishSuccessMeta) => void;
  target: StudioSaveTarget;
  serverManifest: ServerManifestController;
  log: StudioSystemLogApi;
  markSaved: () => void;
  isTeamLive: boolean;
  saveToTeam: () => void;
  captureThumbnail?: () => string | null;
  publish: (input: StudioPublishInput) => Promise<StudioPublishResult | null>;
  setPublishError: (message: string) => void;
}

export interface StudioPublishMediaOverride {
  thumbnailUrl?: string | null;
  previewVideoUrl?: string | null;
}

export interface StudioSavePublishApi {
  saveDraft: (opts?: { isAutosave?: boolean }) => Promise<void>;
  saveSnapshot: (label?: string) => Promise<void>;
  saveAsCopy: () => Promise<string | null>;
  submitPublish: (event: FormEvent, media?: StudioPublishMediaOverride) => Promise<void>;
}

export function useStudioSavePublish(input: UseStudioSavePublishInput): StudioSavePublishApi {
  const {
    token, userId, activeMapId, draftId, isDirty = false, setDraftId, setLastSavedAt, setIsSaving,
    applyVersionMeta, recordPublishSuccess, target, serverManifest, log, markSaved,
    isTeamLive, saveToTeam, captureThumbnail, publish, setPublishError
  } = input;

  const buildArchive = (): Omit<StudioArchivePayload, 'format'> => {
    const cleanTitle = target.title.trim() || 'Untitled Experience';
    const gameVersion = (target.gameVersion ?? target.versionNumber).trim() || '1.0.0';
    const thumb = captureThumbnail?.() ?? undefined;
    return {
      title: cleanTitle,
      slug: target.slug.trim() || slugifyProjectTitle(cleanTitle),
      versionNumber: gameVersion,
      gameVersion,
      ...(target.saveVersion !== undefined ? { saveVersion: target.saveVersion } : {}),
      ...(target.publishVersion !== undefined ? { publishVersion: target.publishVersion } : {}),
      ...(target.publishedVersionId !== undefined ? { publishedVersionId: target.publishedVersionId } : {}),
      ...(target.gameId !== undefined ? { gameId: target.gameId } : {}),
      description: target.description.trim(),
      objects: target.objects,
      scriptCode: target.scriptCode,
      environment: target.environment,
      ...(target.experienceSettings ? { experienceSettings: target.experienceSettings } : {}),
      serverScripts: serverManifest.serverScripts,
      remoteEvents: serverManifest.remoteEvents,
      animations: target.animations,
      animationStateMachine: target.animationStateMachine,
      ...(thumb ? { thumbnailUrl: thumb } : {})
    };
  };

  const resolveProjectId = (): string => activeMapId || draftId || generateMapId();

  const saveDraft = async (opts?: { isAutosave?: boolean }) => {
    const isAutosave = Boolean(opts?.isAutosave);
    const projectId = resolveProjectId();
    const archive = buildArchive();
    if (!isAutosave) setIsSaving(true);
    try {
      const localSaved = await saveLocalProject({ id: projectId, archive, isAutosave });
      if (!draftId) setDraftId(projectId);
      setLastSavedAt(new Date().toLocaleTimeString());
      applyVersionMeta?.(extractVersionMeta(localSaved));

      if (!isAutosave) markSaved();

      if (token && userId) {
        if (isTeamLive) {
          if (!isAutosave) saveToTeam();
          return;
        }
        try {
          const res = await studioDraftsApi.save({
            id: projectId, title: archive.title, slug: archive.slug,
            description: archive.description || undefined,
            gameId: localSaved.gameId ?? target.gameId ?? null,
            ...(target.groupId ? { groupId: target.groupId } : {}),
            objects: archive.objects, scriptCode: archive.scriptCode, environment: archive.environment,
            experienceSettings: target.experienceSettings,
            serverScripts: serverManifest.serverScripts, remoteEvents: serverManifest.remoteEvents,
            animations: target.animations, animationStateMachine: target.animationStateMachine ?? undefined,
            versionNumber: localSaved.gameVersion ?? archive.versionNumber,
            saveVersion: localSaved.saveVersion ?? target.saveVersion,
            gameVersion: localSaved.gameVersion ?? archive.gameVersion,
            publishVersion: localSaved.publishVersion ?? target.publishVersion,
            publishedVersionId: localSaved.publishedVersionId ?? target.publishedVersionId,
            isAutosave
          }, token);
          if (res?.draft?.id) {
            setDraftId(res.draft.id);
            applyVersionMeta?.({
              ...extractVersionMeta(res.draft),
              saveVersion: res.draft.saveVersion ?? localSaved.saveVersion
            });
          }
          if (!isAutosave) log.push('success', 'File', `Saved to ${getProjectStorageLabel()} & Cloud (${archive.objects.length} parts)`);
        } catch {
          if (!isAutosave) log.push('info', 'File', `Saved locally to ${getProjectStorageLabel()} (Cloud offline)`);
        }
      } else if (!isAutosave) {
        log.push('success', 'File', `Saved locally to ${getProjectStorageLabel()} (${archive.objects.length} parts)`);
      }
    } catch (err) {
      if (!isAutosave) log.push('error', 'File', err instanceof Error ? err.message : 'Project save failed');
    } finally {
      if (!isAutosave) setIsSaving(false);
    }
  };

  const saveSnapshot = async (label?: string) => {
    const projectId = resolveProjectId();
    const archive = buildArchive();
    const saved = await saveProjectSnapshot(projectId, label || '', archive);
    if (!draftId) setDraftId(saved.id);
    applyVersionMeta?.(extractVersionMeta(saved));
    setLastSavedAt(new Date().toLocaleTimeString());
    markSaved();
    log.push('success', 'Snapshot', `Saved checkpoint (${saved.snapshots?.length ?? 1} total)`);
  };

  const saveAsCopy = async (): Promise<string | null> => {
    const copyId = generateMapId();
    const archive = buildArchive();
    const copyTitle = `${archive.title} (Copy)`;
    await saveLocalProject({
      id: copyId,
      archive: { ...archive, title: copyTitle, slug: slugifyProjectTitle(copyTitle), saveVersion: 1, publishVersion: null, publishedVersionId: null, gameId: null },
      isAutosave: false,
      incrementSaveVersion: false
    });
    log.push('success', 'File', `Duplicated project as "${copyTitle}" (${copyId})`);
    return copyId;
  };

  const saveRef = useRef(saveDraft);
  saveRef.current = saveDraft;
  const autosaveEnabled = useStudioPreferences((s) => s.autosaveEnabled);
  const autosaveIntervalSec = useStudioPreferences((s) => s.autosaveIntervalSec);

  // Configurable crash-recovery local autosave while document has unsaved edits.
  useEffect(() => {
    if (!isDirty || !autosaveEnabled) return undefined;
    const timer = setTimeout(() => { void saveRef.current({ isAutosave: true }); }, autosaveIntervalSec * 1000);
    return () => clearTimeout(timer);
  }, [isDirty, autosaveEnabled, autosaveIntervalSec, target.objects, target.scriptCode, target.title, target.environment, target.experienceSettings, target.gameVersion]);

  const submitPublish = async (event: FormEvent, media?: StudioPublishMediaOverride) => {
    event.preventDefault();
    if (!target.title.trim() || !token || !userId) {
      if (!token || !userId) setPublishError('Authentication required to publish games.');
      return;
    }
    const gameVersion = (target.gameVersion ?? target.versionNumber).trim() || '1.0.0';
    const customCover = media?.thumbnailUrl?.trim() || null;
    const isDataCover = Boolean(customCover && customCover.startsWith('data:image/'));
    const thumbnailUrl = customCover && !isDataCover ? customCover : undefined;
    const thumbnailDataUrl = isDataCover
      ? (customCover ?? undefined)
      : customCover === null && media?.thumbnailUrl === undefined
        ? (captureThumbnail?.() ?? undefined)
        : undefined;
    const res = await publish({
      title: target.title, slug: target.slug, versionNumber: gameVersion, gameVersion,
      saveVersion: target.saveVersion, gameId: target.gameId, groupId: target.groupId, draftId: draftId || activeMapId || undefined,
      changelog: target.changelog, description: target.description, thumbnailUrl, thumbnailDataUrl,
      previewVideoUrl: media?.previewVideoUrl, objects: target.objects,
      scriptCode: target.scriptCode, serverScripts: serverManifest.serverScripts, remoteEvents: serverManifest.remoteEvents,
      animations: target.animations, animationStateMachine: target.animationStateMachine,
      environment: target.environment, experienceSettings: target.experienceSettings,
      onGameCreated: (gameId) => applyVersionMeta?.({ gameId }),
      token, userId
    });
    if (res) {
      recordPublishSuccess?.({ gameId: res.gameId, publishVersion: res.publishVersion, publishedVersionId: res.publishedVersionId });
      await recordPublishedRelease(
        resolveProjectId(),
        res.publishVersion,
        target.changelog?.trim() || target.description,
        { ...buildArchive(), versionNumber: res.publishVersion, gameVersion: res.publishVersion, publishVersion: res.publishVersion, publishedVersionId: res.publishedVersionId, gameId: res.gameId },
        { gameId: res.gameId, publishedVersionId: res.publishedVersionId }
      ).catch(() => null);
      setLastSavedAt(new Date().toLocaleTimeString());
      markSaved();
      log.push('success', 'Publish', `Released ${target.title} v${res.publishVersion}`);
    }
  };

  return { saveDraft, saveSnapshot, saveAsCopy, submitPublish };
}
