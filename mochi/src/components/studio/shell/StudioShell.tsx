// Wires the editor shell to the document: ribbon + menu actions, the docked
// toolbox / explorer / properties panels, the output console and the status bar.

import React from 'react';
import type { EnvironmentState } from '@/engine/environment/environmentTypes';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import type { GizmoMode } from '@/engine/studio/transformGizmo';
import type { ConstraintKind, TerrainBrush } from '@/engine/studio/advancedTypes';
import type { StudioDocumentApi } from '../useStudioDocument';
import type { ServerManifestController } from '../useServerManifest';
import type { MaterialSelection } from '../StudioMaterialLibraryPanel';
import { StudioEditorShell } from './StudioEditorShell';
import { StudioToolboxPanel, type StudioToolboxTab } from './StudioToolboxPanel';
import { StudioExplorerPanel } from './StudioExplorerPanel';
import { StudioPropertiesPanel } from './StudioPropertiesPanel';
import { StudioOutputPanel, type StudioOutputFilter } from './StudioOutputPanel';
import type { StudioLogEntry } from './useStudioSystemLog';
import type { StudioPanelName, StudioPartOpsActions, StudioRibbonActions, StudioRibbonTab } from './ribbonTypes';
import type { StudioMenuActions } from './StudioMenuBar';
import {
  applyBatchOrSingleObjectUpdate,
  buildShellTerrainActions
} from '@/pages/studio/studioPageActions';
import type { StudioMapDesignerController } from '@/pages/studio/useStudioMapDesigner';

export interface StudioShellProps {
  title: string;
  isDirty: boolean;
  lastSavedAt: string | null;
  isSaving: boolean;
  doc: StudioDocumentApi;
  environment: EnvironmentState;
  onEnvironmentChange: (patch: Partial<EnvironmentState>) => void;
  onEnvironmentReset: () => void;
  serverManifest: ServerManifestController;
  token: string | null;
  logs: StudioLogEntry[];
  onClearLogs: () => void;
  outputFilter: StudioOutputFilter;
  onOutputFilter: (filter: StudioOutputFilter) => void;
  outputCollapsed: boolean;
  onToggleOutputCollapse: () => void;
  panels: Record<StudioPanelName, boolean>;
  onTogglePanel: (panel: StudioPanelName) => void;
  ribbonTab: StudioRibbonTab;
  onRibbonTab: (tab: StudioRibbonTab) => void;
  toolboxTab: StudioToolboxTab;
  onToolboxTab: (tab: StudioToolboxTab) => void;
  onOpenToolboxTab: (tab: string) => void;
  gizmoMode: GizmoMode;
  onGizmoMode: (mode: GizmoMode) => void;
  snapping: boolean;
  onToggleSnap: () => void;
  brush: TerrainBrush;
  onBrushChange: (patch: Partial<TerrainBrush>) => void;
  isSculpting: boolean;
  onToggleSculpting: () => void;
  selectedService: StudioServiceId | null;
  onSelectService: (id: StudioServiceId) => void;
  onSelectObject: (id: string) => void;
  onToggleObjectSelect: (id: string) => void;
  onCreateConstraint: (kind: ConstraintKind) => void;
  onSave: () => void;
  onOpenProjectManager?: () => void;
  onOpenExperienceSettings?: () => void;
  onSaveSnapshot?: () => void;
  onSaveAsCopy?: () => void;
  onImportProject?: () => void;
  onExportProject?: () => void;
  onBakeLightmap?: () => void;
  onOpenInScriptEditor?: (objectId: string) => void;
  onPlaytest: () => void;
  onPublish: () => void;
  onRunScript: () => void;
  onCommand: (command: string) => void;
  onResetPanels: () => void;
  onFocusSelection: () => void;
  onExit?: () => void;
  teamAccessory?: React.ReactNode;
  viewport: React.ReactNode;
  clockLabel: string;
  skyLabel: string;
  mapDesigner?: StudioMapDesignerController;
  partOps?: StudioPartOpsActions;
}

export const StudioShell: React.FC<StudioShellProps> = (props) => {
  const {
    title, isDirty, lastSavedAt, isSaving, doc, environment, onEnvironmentChange,
    onEnvironmentReset, serverManifest, token, logs, onClearLogs, outputFilter,
    onOutputFilter, outputCollapsed, onToggleOutputCollapse, panels, onTogglePanel,
    ribbonTab, onRibbonTab, toolboxTab, onToolboxTab, onOpenToolboxTab, gizmoMode,
    onGizmoMode, snapping, onToggleSnap, brush, onBrushChange, isSculpting,
    onToggleSculpting, selectedService, onSelectService, onSelectObject,
    onToggleObjectSelect, onCreateConstraint, onSave, onOpenProjectManager, onOpenExperienceSettings, onSaveSnapshot,
    onSaveAsCopy, onImportProject, onExportProject,
    onBakeLightmap, onOpenInScriptEditor, onPlaytest, onPublish,
    onRunScript, onCommand, onResetPanels, onFocusSelection, onExit, teamAccessory, viewport,
    clockLabel, skyLabel, mapDesigner, partOps
  } = props;

  const { selectedObject, selectedId, selectedIds, objects } = doc;
  const hasSelection = selectedIds.length > 0;
  const {
    waterLevel,
    handleToggleSculpting,
    handleWaterLevelChange,
    handleGenerateBiome, handleApplyTerrain,
    handleFillMaterial
  } = buildShellTerrainActions(doc, isSculpting, onToggleSculpting);

  const targetIdsFor = (id: string) =>
    selectedIds.length > 1 && selectedIds.includes(id) ? selectedIds : [id];

  const handleUpdateObject = (id: string, updates: Parameters<typeof doc.updateObject>[1]) => {
    applyBatchOrSingleObjectUpdate(selectedIds, id, updates, doc.updateObject);
  };

  const applyMaterial = (selection: MaterialSelection) => {
    if (!selectedId) return;
    handleUpdateObject(selectedId, {
      materialTexture: selection.presetId ?? null,
      textureAccessId: selection.accessId ?? null, textureUrl: selection.url ?? null,
      normalTextureAccessId: selection.normalAccessId ?? null, normalTextureUrl: selection.normalUrl ?? null,
      roughnessTextureAccessId: selection.roughnessAccessId ?? null, roughnessTextureUrl: selection.roughnessUrl ?? null,
      metalnessTextureAccessId: selection.metalnessAccessId ?? null, metalnessTextureUrl: selection.metalnessUrl ?? null,
      aoTextureAccessId: selection.aoAccessId ?? null, aoTextureUrl: selection.aoUrl ?? null
    });
  };

  const handleOpenServerScript = (scriptId: string) => {
    if (!objects.some((o) => o.id === scriptId)) {
      const legacy = serverManifest.serverScripts.find((s) => s.id === scriptId);
      if (legacy) {
        doc.addObject('script', { id: legacy.id, name: legacy.name, parentId: null, serviceId: 'serverscriptservice', luaScript: legacy.code });
      }
    }
    onOpenInScriptEditor?.(scriptId);
  };

  const handleInsertToolboxScript = (luaSnippet: string, name?: string) => {
    const id = doc.addObject('script', {
      ...(name ? { name } : {}),
      parentId: selectedObject && selectedObject.type !== 'script' && selectedObject.type !== 'local_script' && selectedObject.type !== 'module_script' ? selectedObject.id : null,
      serviceId: selectedObject?.serviceId ?? 'serverscriptservice',
      luaScript: luaSnippet
    });
    onOpenInScriptEditor?.(id);
  };

  const ribbonActions: StudioRibbonActions = {
    gizmoMode, onGizmoMode, snapping, onToggleSnap, onAddObject: doc.addObject, hasSelection,
    isAnchored: selectedObject ? selectedObject.anchored !== false : true,
    onToggleAnchor: () => selectedId && doc.toggleAnchor(selectedId),
    onDuplicate: () => doc.duplicateObjects(selectedIds), onDelete: () => doc.deleteObjects(selectedIds),
    onGroup: () => selectedId && doc.groupSelected(selectedId), onUngroup: () => selectedId && doc.ungroupSelected(selectedId),
    canUndo: doc.canUndo, canRedo: doc.canRedo, onUndo: doc.undo, onRedo: doc.redo,
    panels, onTogglePanel, onOpenToolboxTab, onPlaytest, onSave, isSaving,
    brush, onBrushChange, isSculpting, onToggleSculpting: handleToggleSculpting,
    onRunScript,
    onOpenScriptEditor: () => {
      const isScr = (t: string) => t === 'script' || t === 'local_script' || t === 'module_script';
      const target =
        selectedObject && isScr(selectedObject.type)
          ? selectedObject
          : selectedId ? objects.find((o) => o.parentId === selectedId && isScr(o.type)) : null;
      if (target && onOpenInScriptEditor) onOpenInScriptEditor(target.id);
      else onRibbonTab('script');
    },
    onBakeLightmap, onPublish, onOpenExperienceSettings, partOps
  };

  const menuActions: StudioMenuActions = {
    onNewProject: onExit, onOpenProjectManager, onOpenExperienceSettings,
    onSave, onSaveSnapshot, onSaveAsCopy, onImportProject, onExportProject, onPublish, onExit,
    canUndo: doc.canUndo, canRedo: doc.canRedo, onUndo: doc.undo, onRedo: doc.redo,
    onDuplicate: () => doc.duplicateObjects(selectedIds), onDelete: () => doc.deleteObjects(selectedIds),
    onSelectAll: doc.selectAll, hasSelection, panels, onTogglePanel,
    onPlaytest, onRunScript, onBakeLightmap, onFocusSelection, onResetPanels
  };

  return (
    <StudioEditorShell
      documentName={title}
      isDirty={isDirty}
      panels={panels}
      ribbonTab={ribbonTab}
      onRibbonTab={onRibbonTab}
      ribbonActions={ribbonActions}
      menuActions={menuActions}
      teamAccessory={teamAccessory}
      toolboxTab={toolboxTab}
      onSelectToolboxTab={onOpenToolboxTab}
      objects={objects}
      onSelectObject={onSelectObject}
      onFocusObject={doc.focusObject}
      toolbox={
        <StudioToolboxPanel
          tab={toolboxTab}
          onTab={onToolboxTab}
          hideTabStrip
          token={token}
          onAddObject={doc.addObject}
          selectedObject={selectedObject}
          onSelectTerrain={onSelectObject}
          objects={objects}
          brush={brush}
          onBrushChange={onBrushChange}
          isSculpting={isSculpting}
          onToggleSculpting={handleToggleSculpting}
          onCreateConstraint={onCreateConstraint}
          selectionCount={selectedIds.length}
          serverManifest={serverManifest}
          activeTexture={selectedObject?.materialTexture}
          activeAccessId={selectedObject?.textureAccessId}
          onApplyMaterial={applyMaterial}
          waterLevel={waterLevel}
          onWaterLevelChange={handleWaterLevelChange}
          onGenerateBiome={handleGenerateBiome} onApplyTerrain={handleApplyTerrain}
          onFillMaterial={handleFillMaterial}
          selectedIds={selectedIds}
          mapDesigner={mapDesigner}
          onInsertScript={handleInsertToolboxScript}
          onOpenInScriptEditor={handleOpenServerScript}
        />
      }
      viewport={viewport}
      explorer={
        <StudioExplorerPanel
          objects={objects} selectedId={selectedId} selectedIds={selectedIds} selectedService={selectedService}
          onSelectObject={onSelectObject} onToggleObjectSelect={onToggleObjectSelect} onSelectService={onSelectService}
          onAddObject={doc.addObject} onUpdateObject={handleUpdateObject}
          onDeleteObject={(id) => doc.deleteObjects(targetIdsFor(id))} onDeleteSelection={() => doc.deleteObjects(selectedIds)}
          onDuplicateObject={(id) => doc.duplicateObjects(targetIdsFor(id))} onDuplicateSelection={() => doc.duplicateObjects(selectedIds)}
          onGroupSelected={doc.groupSelected} onUngroupSelected={doc.ungroupSelected}
          onRenameObject={(id, name) => doc.updateObject(id, { name })} onFocusObject={doc.focusObject}
          onCutObject={(id) => doc.cutObjects(targetIdsFor(id))} onCopyObject={(id) => doc.copyObjects(targetIdsFor(id))}
          onPasteObjects={doc.pasteObjects} clipboardCount={doc.clipboardCount}
          onReparent={doc.reparentObject} onSelectObjects={doc.select}
          onAddServerScript={() => { const id = doc.addObject('script', { parentId: null, serviceId: 'serverscriptservice' }); onOpenInScriptEditor?.(id); }}
          onAddRemoteEvent={() => doc.addObject('remote_event', { parentId: null, serviceId: 'replicatedstorage' })}
          onOpenInScriptEditor={onOpenInScriptEditor} onOpenExperienceSettings={onOpenExperienceSettings}
        />
      }
      properties={
        <StudioPropertiesPanel
          selectedObject={selectedObject}
          selectedService={selectedService}
          selectedCount={selectedIds.length}
          selectedIds={selectedIds}
          objects={objects}
          environment={environment}
          onEnvironmentChange={onEnvironmentChange}
          onEnvironmentReset={onEnvironmentReset}
          onUpdateObject={handleUpdateObject}
          onAddObject={doc.addObject}
          onOpenInScriptEditor={onOpenInScriptEditor}
          onOpenExperienceSettings={onOpenExperienceSettings}
          onOpenToolboxTab={onOpenToolboxTab}
        />
      }
      output={
        <div className="flex flex-col min-h-0 h-full w-full">
          <StudioOutputPanel
            logs={logs}
            filter={outputFilter}
            onFilter={onOutputFilter}
            onClear={onClearLogs}
            collapsed={outputCollapsed}
            onToggleCollapse={onToggleOutputCollapse}
          />
        </div>
      }
      status={{
        partCount: objects.length,
        selectionLabel: selectedObject
          ? selectedObject.name
          : selectedService
            ? getStudioService(selectedService)?.name ?? null
            : null,
        clockLabel,
        skyLabel,
        isDirty,
        lastSavedAt,
        onCommand
      }}
    />
  );
};
