// Extracted StudioPage callbacks (constraint creation, lightmap baking, `.mochi` file I/O,
// command bar dispatch, and unload/escape lifecycle listeners).

import { useCallback, useEffect } from 'react';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { normalizeExperienceSettings, type ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import type { StudioAnimationsApi } from '../../components/studio/useStudioAnimations';
import type { ServerManifestController } from '../../components/studio/useServerManifest';
import type { StudioRibbonTab } from '../../components/studio/shell/ribbonTypes';
import { DEFAULT_CONSTRAINT, type ConstraintKind } from '../../engine/studio/advancedTypes';
import { isBoilerplatePartStub, SCRIPT_CLASS_TYPES } from '../../engine/studio/scriptTargetHelpers';
import type { StudioObject } from '../../engine/studio/types';
import {
  executeStudioCommand,
  exportStudioProjectFile,
  importStudioProjectFile,
  runStudioLightmapBake,
  type LogFn,
  type StudioArchivePayload
} from './studioPageActions';

import type { StudioVersionMetaPatch } from './useStudioVersioning';

export interface UseStudioPageOpsParams {
  doc: StudioDocumentApi;
  animation: StudioAnimationsApi;
  serverManifest: ServerManifestController;
  environment: EnvironmentState;
  experienceSettings: ExperienceSettings;
  setExperienceSettings: (next: ExperienceSettings) => void;
  updateEnvironment: (patch: Partial<EnvironmentState>) => void;
  replaceEnvironment: (next: EnvironmentState) => void;
  title: string;
  slug: string;
  versionNumber: string;
  description: string;
  saveVersion?: number;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  scriptCode: string;
  setTitle: (v: string) => void;
  setSlug: (v: string) => void;
  setVersionNumber: (v: string) => void;
  setDescription: (v: string) => void;
  applyVersionMeta?: (meta: StudioVersionMetaPatch) => void;
  setScriptCode: (v: string) => void;
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onToggleExperienceSettings?: () => void;
  setRibbonTab: (tab: StudioRibbonTab) => void;
  setActiveScriptTargetId: (id: string | null) => void;
  saveDraft: () => Promise<void>;
  runLuaTest: (code: string) => Promise<void>;
  clearLogs: () => void;
  logPush: LogFn;
}

export function useStudioPageOps(params: UseStudioPageOpsParams) {
  const {
    doc, animation, serverManifest, environment, experienceSettings, setExperienceSettings,
    updateEnvironment, replaceEnvironment,
    title, slug, versionNumber, description, saveVersion, publishVersion, publishedVersionId, gameId, scriptCode,
    setTitle, setSlug, setVersionNumber, setDescription, applyVersionMeta, setScriptCode,
    isPlaying, setIsPlaying, onToggleExperienceSettings, setRibbonTab, setActiveScriptTargetId,
    saveDraft, runLuaTest, clearLogs, logPush
  } = params;

  useEffect(() => {
    if (!onToggleExperienceSettings) return undefined;
    const onAltS = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onToggleExperienceSettings();
      }
    };
    window.addEventListener('keydown', onAltS);
    return () => window.removeEventListener('keydown', onAltS);
  }, [onToggleExperienceSettings]);
  const {
    objects, selectedIds, isDirty, addObject, deleteObjects,
    duplicateObjects, selectAll, undo, redo
  } = doc;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'F5') {
        event.preventDefault();
        if (event.shiftKey) setIsPlaying(false);
        return;
      }
      if (event.key !== 'Escape') return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        el.blur();
        return;
      }
      setIsPlaying(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isPlaying, setIsPlaying]);

  const handleCreateConstraint = useCallback((kind: ConstraintKind) => {
    if (selectedIds.length < 2) return;
    const preset: StudioObject = {
      id: `obj_constraint_${Date.now()}_${objects.length + 1}`,
      name: `Joint_${kind}_${objects.length + 1}`,
      type: 'constraint',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: '#c084fc',
      constraint: { ...DEFAULT_CONSTRAINT, kind, attachment0: selectedIds[0], attachment1: selectedIds[1] }
    };
    addObject('constraint', preset);
    logPush('success', 'Physics', `Created ${kind} joint between two parts`);
  }, [selectedIds, objects.length, addObject, logPush]);

  const handleBakeLightmap = useCallback(() => {
    void runStudioLightmapBake({ objects, environment, log: logPush });
  }, [objects, environment, logPush]);

  const applyArchive = useCallback((loaded: Omit<StudioArchivePayload, 'format'>) => {
    setTitle(loaded.title);
    setSlug(loaded.slug);
    setVersionNumber(loaded.gameVersion || loaded.versionNumber);
    setDescription(loaded.description);
    applyVersionMeta?.({
      saveVersion: loaded.saveVersion ?? 1,
      gameVersion: loaded.gameVersion ?? loaded.versionNumber,
      publishVersion: loaded.publishVersion ?? null,
      publishedVersionId: loaded.publishedVersionId ?? null,
      gameId: loaded.gameId ?? null
    });
    doc.replaceObjects(loaded.objects);
    setScriptCode(loaded.scriptCode);
    replaceEnvironment(loaded.environment);
    if (loaded.experienceSettings) setExperienceSettings(normalizeExperienceSettings(loaded.experienceSettings));
    serverManifest.replaceManifest({
      serverScripts: loaded.serverScripts ?? [],
      remoteEvents: loaded.remoteEvents ?? []
    });
    if (loaded.animations) animation.replaceClips(loaded.animations);
    if (loaded.animationStateMachine !== undefined) animation.setGraph(loaded.animationStateMachine ?? null);
  }, [doc, replaceEnvironment, setExperienceSettings, serverManifest, animation, setTitle, setSlug, setVersionNumber, setDescription, applyVersionMeta, setScriptCode]);

  const handleExportProject = useCallback(() => {
    void exportStudioProjectFile(
      {
        title, slug, versionNumber, gameVersion: versionNumber,
        ...(saveVersion !== undefined ? { saveVersion } : {}),
        ...(publishVersion !== undefined ? { publishVersion } : {}),
        ...(publishedVersionId !== undefined ? { publishedVersionId } : {}),
        ...(gameId !== undefined ? { gameId } : {}),
        description, objects, scriptCode,
        environment, experienceSettings, serverScripts: serverManifest.serverScripts, remoteEvents: serverManifest.remoteEvents,
        animations: animation.clips, animationStateMachine: animation.graph
      },
      logPush
    );
  }, [title, slug, versionNumber, saveVersion, publishVersion, publishedVersionId, gameId, description, objects, scriptCode, environment, experienceSettings, serverManifest, animation, logPush]);

  const handleImportProject = useCallback(() => {
    void importStudioProjectFile(applyArchive, logPush);
  }, [applyArchive, logPush]);

  const handleOpenInScriptEditor = useCallback((objectId: string) => {
    const target = objects.find((item) => item.id === objectId) ?? null;
    if (target && !SCRIPT_CLASS_TYPES.has(target.type)) {
      const hasLegacyInline = Boolean(target.luaScript?.trim()) && !isBoilerplatePartStub(target);
      if (!hasLegacyInline) {
        const existingChild = objects.find(
          (child) => child.parentId === target.id && SCRIPT_CLASS_TYPES.has(child.type)
        );
        if (existingChild) {
          setActiveScriptTargetId(existingChild.id);
          setRibbonTab('script');
          return;
        }
        const createdId = addObject('script', {
          name: 'Script',
          parentId: target.id,
          serviceId: target.serviceId ?? 'workspace',
          luaScript: `-- Script inside ${target.name}\nlocal part = script.Parent\n\npart.Touched:Connect(function(player)\n  print(player.Name .. " touched " .. part.Name)\nend)\n`
        });
        setActiveScriptTargetId(createdId);
        setRibbonTab('script');
        return;
      }
    }
    setActiveScriptTargetId(objectId);
    setRibbonTab('script');
  }, [objects, addObject, setActiveScriptTargetId, setRibbonTab]);

  const handleCommand = useCallback((command: string) => {
    executeStudioCommand(command, {
      onPlay: () => setIsPlaying(true),
      onStop: () => setIsPlaying(false),
      onSave: () => void saveDraft(),
      onPublish: () => setRibbonTab('publish'),
      onClearLogs: clearLogs,
      onSelectAll: selectAll,
      onUndo: undo,
      onRedo: redo,
      onDeleteSelection: () => deleteObjects(selectedIds),
      onDuplicateSelection: () => duplicateObjects(selectedIds),
      onAddObject: addObject,
      onBakeLightmap: handleBakeLightmap,
      onExportProject: handleExportProject,
      onImportProject: handleImportProject,
      onEnvironmentChange: updateEnvironment,
      onRunLua: runLuaTest,
      log: logPush
    });
  }, [
    setIsPlaying, saveDraft, setRibbonTab, clearLogs, selectAll, undo, redo,
    deleteObjects, duplicateObjects, selectedIds, addObject, handleBakeLightmap,
    handleExportProject, handleImportProject, updateEnvironment, runLuaTest, logPush
  ]);

  return {
    applyArchive,
    handleCreateConstraint,
    handleBakeLightmap,
    handleExportProject,
    handleImportProject,
    handleOpenInScriptEditor,
    handleCommand
  };
}
