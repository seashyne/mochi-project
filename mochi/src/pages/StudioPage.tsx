// Mochi Creator Studio root page: owns the document, team, environment and
// publish state, then hands the chrome to StudioShell (menu bar, ribbon,
// toolbox, viewport, explorer, properties, output, status bar).
//
// Viewport surfaces live in ./studio/StudioViewport, the save/publish round-trips
// in ./studio/useStudioSavePublish and the Lua run state in
// ./studio/useStudioScriptRunner, so this file stays wiring only.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { GameSummary } from '../api/types';
import { useAuthStore } from '../store/useAuthStore';
import { useI18n } from '../i18n/context';
import { StudioScene } from '../engine/studio/studioScene';
import { DEFAULT_LUA_SCRIPT, INITIAL_STUDIO_OBJECTS } from '../components/studio/studioDefaults';
import { useStudioTeamBridge } from '../components/studio/team/useStudioTeamBridge';
import { StudioTeamPresence } from '../components/studio/team/StudioTeamPresence';
import { useStudioPublish } from '../components/studio/useStudioPublish';
import { useStudioDocument } from '../components/studio/useStudioDocument';
import { Studio3DCanvas } from '../components/studio/Studio3DCanvas';
import { useStudioAnimations } from '../components/studio/useStudioAnimations';
import { useStudioShortcuts } from '../components/studio/useStudioShortcuts';
import { useStudioEnvironment } from '../components/studio/useStudioEnvironment';
import { useServerManifest } from '../components/studio/useServerManifest';
import { StudioShell } from '../components/studio/shell/StudioShell';
import type { StudioToolboxTab } from '../components/studio/shell/StudioToolboxPanel';
import type { StudioOutputFilter } from '../components/studio/shell/StudioOutputPanel';
import { DEFAULT_PANELS, type StudioPanelName, type StudioRibbonTab } from '../components/studio/shell/StudioRibbon';
import { useStudioSystemLog } from '../components/studio/shell/useStudioSystemLog';
import { STUDIO_SERVICES, type StudioServiceId } from '../engine/studio/services';
import { clockTimeFromEnvironment, formatClockTime } from '../engine/environment/timeOfDay';
import { getSkyboxPreset } from '../engine/environment/skyboxPresets';
import type { GizmoMode } from '../engine/studio/transformGizmo';
import { DEFAULT_TERRAIN_BRUSH, type TerrainBrush, type TerrainData } from '../engine/studio/advancedTypes';
import { DEFAULT_EXPERIENCE_SETTINGS, normalizeExperienceSettings, type ExperienceSettings } from '../engine/studio/experienceSettings';
import { StudioViewport, VIEW_BY_TAB } from './studio/StudioViewport';
import { StudioModals } from './studio/StudioModals';
import { useStudioSavePublish } from './studio/useStudioSavePublish';
import { useStudioScriptRunner } from './studio/useStudioScriptRunner';
import { useStudioPageOps } from './studio/useStudioPageOps';
import { useStudioMapDesigner } from './studio/useStudioMapDesigner';
import { useStudioPartOps } from './studio/useStudioPartOps';
import { useStudioVersioning } from './studio/useStudioVersioning';
import { useStudioViewportMenu } from './studio/useStudioViewportMenu';
import { useServerScriptSync } from './studio/useServerScriptSync';

export interface StudioPageProps {
  onGamePublished: (newGame: GameSummary) => void;
  initialProjectId?: string | null;
  mapId?: string | null;
  onOpenProject?: (projectId: string) => void;
  onExit?: () => void;
}

export const StudioPage: React.FC<StudioPageProps> = ({ onGamePublished, initialProjectId, mapId, onOpenProject, onExit }) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const activeMapId = mapId || initialProjectId || null;

  const [ribbonTab, setRibbonTab] = useState<StudioRibbonTab>('home');
  const [panels, setPanels] = useState<Record<StudioPanelName, boolean>>(DEFAULT_PANELS);
  const [toolboxTab, setToolboxTab] = useState<StudioToolboxTab>('map');
  const [outputFilter, setOutputFilter] = useState<StudioOutputFilter>('all');
  const [outputCollapsed, setOutputCollapsed] = useState(false);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [snapping, setSnapping] = useState(false);
  const [selectedService, setSelectedService] = useState<StudioServiceId | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [brush, setBrush] = useState<TerrainBrush>(DEFAULT_TERRAIN_BRUSH);
  const [isSculpting, setIsSculpting] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(activeMapId);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [activeScriptTargetId, setActiveScriptTargetId] = useState<string | null>(null);
  const [isProjectManagerOpen, setIsProjectManagerOpen] = useState(false);
  const [isExperienceSettingsOpen, setIsExperienceSettingsOpen] = useState(false);
  const [experienceSettings, setExperienceSettings] = useState<ExperienceSettings>(() => normalizeExperienceSettings(DEFAULT_EXPERIENCE_SETTINGS));

  const view = VIEW_BY_TAB[ribbonTab];

  const sceneEngine = useMemo(() => {
    const engine = new StudioScene();
    INITIAL_STUDIO_OBJECTS.forEach((obj) => engine.addObject(obj));
    return engine;
  }, []);

  const doc = useStudioDocument(sceneEngine, INITIAL_STUDIO_OBJECTS);
  const animation = useStudioAnimations(sceneEngine, doc.objects);
  const {
    objects, selectedIds, selectedId, isDirty, markSaved, updateObject,
    transformObject, deleteObjects, duplicateObjects, toggleAnchor, groupSelected,
    select, toggleSelect, selectAll, undo, redo
  } = doc;

  const [scriptCode, setScriptCode] = useState<string>(DEFAULT_LUA_SCRIPT);
  const { environment, updateEnvironment, resetEnvironment, replaceEnvironment } = useStudioEnvironment();
  const rawServerManifest = useServerManifest();
  const serverManifest = useServerScriptSync(doc, rawServerManifest);
  const versioning = useStudioVersioning();

  const clockHours = clockTimeFromEnvironment(environment);
  const skybox = getSkyboxPreset(environment.skyboxId);
  const log = useStudioSystemLog([
    { level: 'info', source: 'Studio', message: `Opened project with ${STUDIO_SERVICES.length} services` },
    { level: 'info', source: 'Workspace', message: `${INITIAL_STUDIO_OBJECTS.length} parts, baseplate at y=0` },
    { level: 'info', source: 'Lighting', message: `ClockTime ${formatClockTime(clockHours)} | ${skybox.label} skybox` },
    { level: 'success', source: 'Renderer', message: 'WebGL viewport ready' }
  ]);
  const scriptRunner = useStudioScriptRunner(log, () => objects, () => activeScriptTargetId);
  const { publishNotice, publishError, setPublishError, isPublishing, publishProgress, publish } = useStudioPublish(t, onGamePublished);

  useEffect(() => () => sceneEngine.destroy(), [sceneEngine]);

  const team = useStudioTeamBridge({
    mapId: activeMapId, token, selfId: user?.id ?? null, doc, scriptCode, environment, setScriptCode,
    setTitle: versioning.setTitle, setSlug: versioning.setSlug, setDescription: versioning.setDescription,
    setDraftId, setLastSavedAt, applyVersionMeta: versioning.applyVersionMeta,
    hydrateGroupId: versioning.hydrateGroupId, replaceEnvironment,
    replaceExperienceSettings: (next) => setExperienceSettings(normalizeExperienceSettings(next as Partial<ExperienceSettings>)),
    replaceAnimations: animation.replaceClips, animations: animation.clips, animationStateMachine: animation.graph, replaceAnimationStateMachine: animation.setGraph, serverManifest, markSaved
  });

  const persistence = useStudioSavePublish({
    token, userId: user?.id ?? null, activeMapId, draftId, isDirty, setDraftId, setLastSavedAt, setIsSaving: setIsSavingDraft,
    applyVersionMeta: versioning.applyVersionMeta, recordPublishSuccess: versioning.recordPublishSuccess,
    serverManifest, log, markSaved, isTeamLive: team.isLive, saveToTeam: team.save, captureThumbnail: () => sceneEngine.captureThumbnail(), publish, setPublishError,
    target: { ...versioning.metaSnapshot, objects, scriptCode, environment, experienceSettings, animations: animation.clips, animationStateMachine: animation.graph }
  });

  const {
    applyArchive, handleCreateConstraint, handleBakeLightmap,
    handleExportProject, handleImportProject, handleOpenInScriptEditor, handleCommand
  } = useStudioPageOps({
    doc, animation, serverManifest, environment, experienceSettings, setExperienceSettings, updateEnvironment, replaceEnvironment,
    ...versioning.metaSnapshot, scriptCode,
    setTitle: versioning.setTitle, setSlug: versioning.setSlug, setVersionNumber: versioning.setGameVersion, setDescription: versioning.setDescription,
    applyVersionMeta: versioning.applyVersionMeta, setScriptCode,
    isPlaying, setIsPlaying, onToggleExperienceSettings: () => setIsExperienceSettingsOpen((v) => !v), setRibbonTab, setActiveScriptTargetId,
    saveDraft: persistence.saveDraft, runLuaTest: (code) => scriptRunner.runTest(code),
    clearLogs: log.clear, logPush: log.push
  });

  useStudioShortcuts({
    enabled: view === 'builder' && !isPlaying && !isProjectManagerOpen && !isExperienceSettingsOpen,
    selectedId, selectedIds,
    onDuplicate: duplicateObjects, onDelete: deleteObjects, onGroup: groupSelected,
    onToggleAnchor: toggleAnchor, onUndo: undo, onRedo: redo, onSelectAll: selectAll,
    onCopy: doc.copyObjects, onCut: doc.cutObjects, onPaste: () => doc.pasteObjects(),
    onFocus: () => sceneEngine.focusSelection?.(),
    onSave: () => void persistence.saveDraft(),
    onImportProject: handleImportProject,
    onExportProject: handleExportProject,
    onPlaytest: () => { setIsPlaying(true); log.push('info', 'Test', 'Playtest session started'); }
  });

  const togglePanel = useCallback((panel: StudioPanelName) => setPanels((prev) => ({ ...prev, [panel]: !prev[panel] })), []);
  const openToolboxTab = useCallback((tab: string) => { setToolboxTab(tab as StudioToolboxTab); setPanels((prev) => ({ ...prev, toolbox: true })); }, []);
  const handleSelectService = useCallback((id: StudioServiceId) => { setSelectedService(id); select([]); }, [select]);
  const handleSelectObject = useCallback((id: string) => { setSelectedService(null); select([id]); }, [select]);
  const handleToggleObjectSelect = useCallback((id: string) => { setSelectedService(null); toggleSelect(id); }, [toggleSelect]);
  const handleCanvasSelect = useCallback((id: string | null) => { if (id) setSelectedService(null); }, []);
  const handleBrushChange = useCallback((patch: Partial<TerrainBrush>) => setBrush((prev) => ({ ...prev, ...patch })), []);
  const handleTerrainEdit = useCallback((id: string, terrain: TerrainData) => updateObject(id, { terrain }, { mergeKey: `terrain:${id}` }), [updateObject]);

  const mapDesigner = useStudioMapDesigner({
    doc, sceneEngine, setTitle: versioning.setTitle, setDescription: versioning.setDescription, updateEnvironment,
    onExitSculpting: () => setIsSculpting(false), logPush: log.push
  });
  const partOps = useStudioPartOps({ doc, logPush: log.push });
  const viewportMenu = useStudioViewportMenu({ doc, sceneEngine, onOpenInScriptEditor: handleOpenInScriptEditor });

  const canvas = (
    <Studio3DCanvas
      sceneEngine={sceneEngine} variant="docked"
      onSelect={handleCanvasSelect} onSelectionSet={select}
      onTransform={transformObject} onTransformSet={doc.transformMany}
      environment={environment} brush={isSculpting ? brush : null} onTerrainEdit={handleTerrainEdit}
      gizmoMode={gizmoMode} onGizmoModeChange={(m) => { setGizmoMode(m); setIsSculpting(false); mapDesigner.cancelPlacement(); }}
      snapping={snapping} onSnappingChange={setSnapping} objects={objects} selectedIds={selectedIds}
      onCopy={() => doc.copyObjects(selectedIds)} onCut={() => doc.cutObjects(selectedIds)} onPaste={() => doc.pasteObjects()} clipboardCount={doc.clipboardCount}
      onViewportContextMenu={viewportMenu.openViewportMenu}
      mapPlacement={mapDesigner.placement} onMapPlace={mapDesigner.handleMapPlace}
      onRotatePlacement={mapDesigner.rotatePlacement} onCancelPlacement={mapDesigner.cancelPlacement}
      onDropAsset={mapDesigner.handleDropAsset} gizmoSpace={partOps.gizmoSpace} onToggleGizmoSpace={partOps.toggleGizmoSpace}
      collisionsEnabled={partOps.collisionsEnabled} onToggleCollisions={partOps.toggleCollisions}
      joinSurfaces={partOps.joinSurfaces} onToggleJoinSurfaces={partOps.toggleJoinSurfaces} onDirectDragEnd={partOps.handleDirectDragEnd}
    />
  );

  const viewport = (
    <StudioViewport
      view={view}
      canvas={canvas}
      objects={objects}
      animation={animation}
      script={{
        ...scriptRunner, code: scriptCode, onCodeChange: setScriptCode, activeScriptTargetId,
        onSelectScriptTarget: setActiveScriptTargetId,
        onObjectScriptChange: (id, luaScript) => updateObject(id, { luaScript }),
        onToggleScriptEnabled: (id, visible) => updateObject(id, { visible }),
        onBackToViewport: () => setRibbonTab('home'),
        onCreateScript: (type, serviceId) => { const id = doc.addObject(type, { parentId: null, serviceId }); handleOpenInScriptEditor(id); }
      }}
      publish={{
        ...versioning.metaSnapshot, projectId: activeMapId || draftId, token, isDirty,
        notice: publishNotice, error: publishError, isPublishing, progress: publishProgress,
        onTitleChange: versioning.setTitle, onSlugChange: versioning.setSlug, onVersionChange: versioning.setGameVersion,
        onDescriptionChange: versioning.setDescription, onChangelogChange: versioning.setChangelog, onSubmit: persistence.submitPublish, onCaptureThumbnail: () => sceneEngine.captureThumbnail(),
        onSaveDraftNow: () => persistence.saveDraft(), onSaveSnapshot: (label) => persistence.saveSnapshot(label),
        onRestoreArchive: (arch) => { applyArchive(arch); log.push('success', 'Snapshot', `Restored "${arch.title}"`); },
        onExportMochi: handleExportProject, onImportMochi: handleImportProject,
        onOpenPublish: () => setRibbonTab('publish'), onClosePublish: () => setRibbonTab('home')
      }}
      play={isPlaying ? {
        objects, title: versioning.title, environment, experienceSettings, scriptCode,
        onStop: () => setIsPlaying(false),
        onLog: (level, message) => log.push(level, 'Playtest', message)
      } : undefined}
    />
  );

  return (
    <>
      <StudioShell
        title={versioning.title} isDirty={isDirty} lastSavedAt={lastSavedAt} isSaving={isSavingDraft}
        doc={doc} environment={environment} onEnvironmentChange={updateEnvironment} onEnvironmentReset={resetEnvironment}
        serverManifest={serverManifest} token={token} logs={log.logs} onClearLogs={log.clear}
        outputFilter={outputFilter} onOutputFilter={setOutputFilter} outputCollapsed={outputCollapsed}
        onToggleOutputCollapse={() => setOutputCollapsed((prev) => !prev)}
        panels={panels} onTogglePanel={togglePanel} ribbonTab={ribbonTab} onRibbonTab={setRibbonTab}
        toolboxTab={toolboxTab} onToolboxTab={setToolboxTab} onOpenToolboxTab={openToolboxTab}
        gizmoMode={gizmoMode} onGizmoMode={(m) => { setGizmoMode(m); setIsSculpting(false); mapDesigner.cancelPlacement(); }}
        snapping={snapping} onToggleSnap={() => setSnapping((prev) => !prev)}
        brush={brush} onBrushChange={handleBrushChange} isSculpting={isSculpting}
        onToggleSculpting={() => setIsSculpting((prev) => { if (!prev) mapDesigner.cancelPlacement(); return !prev; })}
        selectedService={selectedService} onSelectService={handleSelectService}
        onSelectObject={handleSelectObject} onToggleObjectSelect={handleToggleObjectSelect}
        onCreateConstraint={handleCreateConstraint} onSave={() => void persistence.saveDraft()}
        onOpenProjectManager={() => setIsProjectManagerOpen(true)} onOpenExperienceSettings={() => setIsExperienceSettingsOpen(true)}
        onSaveSnapshot={() => void persistence.saveSnapshot()} onSaveAsCopy={() => void persistence.saveAsCopy()}
        onImportProject={handleImportProject} onExportProject={handleExportProject} onBakeLightmap={handleBakeLightmap}
        onOpenInScriptEditor={handleOpenInScriptEditor}
        onPlaytest={() => { setIsPlaying(true); log.push('info', 'Test', 'Playtest session started'); }}
        onPublish={() => setRibbonTab('publish')}
        onRunScript={() => {
          setRibbonTab('script');
          const activeTarget = activeScriptTargetId ? objects.find((o) => o.id === activeScriptTargetId) : null;
          void scriptRunner.runTest(activeTarget ? (activeTarget.luaScript ?? '') : scriptCode, activeTarget?.id ?? null);
        }}
        onCommand={handleCommand} onResetPanels={() => setPanels(DEFAULT_PANELS)}
        onFocusSelection={() => sceneEngine.focusSelection?.()} onExit={onExit}
        teamAccessory={<StudioTeamPresence team={team} />} viewport={viewport}
        clockLabel={formatClockTime(clockHours)} skyLabel={skybox.label}
        mapDesigner={mapDesigner} partOps={partOps.actions}
      />
      <StudioModals
        team={team} projectId={activeMapId || draftId} {...versioning.metaSnapshot} objectCount={objects.length}
        isProjectManagerOpen={isProjectManagerOpen} onCloseProjectManager={() => setIsProjectManagerOpen(false)}
        isExperienceSettingsOpen={isExperienceSettingsOpen} onCloseExperienceSettings={() => setIsExperienceSettingsOpen(false)}
        experienceSettings={experienceSettings}
        onUpdateExperienceSettings={(patch) => setExperienceSettings((prev) => normalizeExperienceSettings({ ...prev, ...patch }))}
        onResetExperienceSettings={() => setExperienceSettings(normalizeExperienceSettings(DEFAULT_EXPERIENCE_SETTINGS))}
        onUpdateMeta={versioning.updateMeta}
        onSaveNow={() => persistence.saveDraft()} onSaveSnapshot={(label) => persistence.saveSnapshot(label)}
        onSaveAsCopy={() => persistence.saveAsCopy()}
        onRestoreArchive={(arch) => { applyArchive(arch); log.push('success', 'Snapshot', `Restored "${arch.title}"`); }}
        onImportFile={handleImportProject} onExportFile={handleExportProject} onOpenProject={onOpenProject}
        onOpenPublish={() => setRibbonTab('publish')}
        onOpenAnalytics={() => setRibbonTab('analytics')}
      />
      {viewportMenu.menuNode}
    </>
  );
};

export default StudioPage;
