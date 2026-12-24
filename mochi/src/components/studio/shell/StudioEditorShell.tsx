// Studio editor shell: title bar, ribbon, dockable workspace layout, customizer, and status bar.
// Slots allow host pages to supply tool components without chrome coupling.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioObject } from '@/engine/studio/types';
import { useStudioUiTokens } from '@/store/useStudioUiTokens';
import { useStudioPreferences } from '@/store/useStudioPreferences';
import { MOCHI_VERSIONS } from '@/config/version';
import { NativeWindowBar } from '../../common/NativeWindowBar';
import { StudioMenuBar, type StudioMenuActions } from './StudioMenuBar';
import {
  StudioRibbon,
  type StudioPanelName,
  type StudioRibbonActions,
  type StudioRibbonTab
} from './StudioRibbon';
import { StudioStatusBar, type StudioStatusBarProps } from './StudioStatusBar';
import { StudioWorkspaceCustomizer, type CustomizerTab } from './StudioWorkspaceCustomizer';
import { StudioActivityRail } from './StudioActivityRail';
import { StudioCommandPalette } from './StudioCommandPalette';
import { isEditableContextTarget, StudioEditableContextMenu } from './StudioEditableContextMenu';
import type { PaletteCategory } from './commandPaletteCatalog';
import type { StudioToolboxTab } from './StudioToolboxPanel';
import { StudioDockContainer } from '../layout/StudioDockContainer';
import { createDefaultLayout } from '../layout/layoutDefaults';
import {
  WORKSPACE_PRESETS,
  deleteCustomLayout,
  loadCustomLayouts,
  saveCustomLayout,
  type CustomSavedLayout,
  type WorkspaceLayoutPreset,
  type WorkspacePresetId
} from '../layout/layoutPresets';
import type { LayoutNode, StudioPanelSlots } from '../layout/layoutTypes';

export interface StudioEditorShellProps {
  documentName: string;
  isDirty: boolean;
  panels: Record<StudioPanelName, boolean>;
  ribbonTab: StudioRibbonTab;
  onRibbonTab: (tab: StudioRibbonTab) => void;
  ribbonActions: StudioRibbonActions;
  menuActions: StudioMenuActions;
  teamAccessory?: React.ReactNode;
  onCollaborate?: () => void;
  toolboxTab?: StudioToolboxTab;
  onSelectToolboxTab?: (tab: StudioToolboxTab) => void;
  objects?: StudioObject[];
  onSelectObject?: (id: string) => void;
  onFocusObject?: (id: string) => void;
  toolbox?: React.ReactNode;
  viewport: React.ReactNode;
  explorer?: React.ReactNode;
  properties?: React.ReactNode;
  output?: React.ReactNode;
  status: StudioStatusBarProps;
}

const ALL_TOGGLE_PANELS: StudioPanelName[] = ['toolbox', 'explorer', 'properties', 'output'];

export const StudioEditorShell: React.FC<StudioEditorShellProps> = ({
  documentName, isDirty, panels, ribbonTab, onRibbonTab, ribbonActions, menuActions,
  teamAccessory, onCollaborate, toolboxTab, onSelectToolboxTab, objects = [],
  onSelectObject, onFocusObject, toolbox, viewport, explorer, properties, output, status
}) => {
  const ribbonMode = useStudioUiTokens((s) => s.ribbonMode);
  const updateTokens = useStudioUiTokens((s) => s.updateTokens);
  const startupWorkspace = useStudioPreferences((s) => s.defaultStartupWorkspace);
  const [resetSignal, setResetSignal] = useState(0);
  const [customizer, setCustomizer] = useState<{ open: boolean; tab: CustomizerTab }>({
    open: false,
    tab: 'layout'
  });
  const [palette, setPalette] = useState<{ open: boolean; category: PaletteCategory }>({
    open: false,
    category: 'all'
  });
  const [editMenu, setEditMenu] = useState<{ x: number; y: number; target: HTMLElement } | null>(null);
  const [activePresetId, setActivePresetId] = useState<WorkspacePresetId | null>(startupWorkspace);
  const [customLayouts, setCustomLayouts] = useState<CustomSavedLayout[]>(() => loadCustomLayouts());
  const [layoutOverride, setLayoutOverride] = useState<{ version: number; tree: LayoutNode } | null>(() => {
    if (startupWorkspace === 'balanced') return null;
    const preset = WORKSPACE_PRESETS.find((p) => p.id === startupWorkspace);
    return preset ? { version: 1, tree: preset.createTree() } : null;
  });
  const latestLayoutRef = useRef<LayoutNode>(createDefaultLayout());

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        setPalette((prev) => ({ open: !prev.open, category: 'all' }));
      } else if (key === 'i' && !event.shiftKey) {
        const target = event.target as HTMLElement | null;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) return;
        event.preventDefault();
        setPalette({ open: true, category: 'insert' });
      }
    };
    const onContextMenu = (event: MouseEvent) => event.preventDefault();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('contextmenu', onContextMenu, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('contextmenu', onContextMenu, true);
    };
  }, []);

  const slots = useMemo<StudioPanelSlots>(
    () => ({ toolbox, viewport, explorer, properties, output }),
    [toolbox, viewport, explorer, properties, output]
  );

  const syncPanels = useCallback(
    (desired: Record<StudioPanelName, boolean>) => {
      for (const id of ALL_TOGGLE_PANELS) {
        if (panels[id] !== desired[id]) ribbonActions.onTogglePanel(id);
      }
    },
    [panels, ribbonActions]
  );

  const handleApplyPreset = useCallback(
    (preset: WorkspaceLayoutPreset) => {
      setActivePresetId(preset.id);
      setLayoutOverride((prev) => ({ version: (prev?.version ?? 0) + 1, tree: preset.createTree() }));
      syncPanels(preset.panels);
    },
    [syncPanels]
  );

  const handleApplyCustomLayout = useCallback(
    (saved: CustomSavedLayout) => {
      setActivePresetId(null);
      setLayoutOverride((prev) => ({ version: (prev?.version ?? 0) + 1, tree: saved.tree }));
      syncPanels(saved.panels);
    },
    [syncPanels]
  );

  const handleSaveCustomLayout = useCallback(
    (name: string) => {
      setCustomLayouts(saveCustomLayout(name, latestLayoutRef.current, panels));
    },
    [panels]
  );

  const handleDeleteCustomLayout = useCallback((id: string) => {
    setCustomLayouts(deleteCustomLayout(id));
  }, []);

  const handleResetLayout = useCallback(() => {
    setActivePresetId('balanced');
    menuActions.onResetPanels?.();
    setResetSignal((prev) => prev + 1);
  }, [menuActions]);

  const handleLayoutChange = useCallback((tree: LayoutNode) => {
    latestLayoutRef.current = tree;
  }, []);

  const openCustomizer = useCallback((tab: CustomizerTab = 'layout') => {
    setCustomizer({ open: true, tab });
  }, []);

  const wrappedMenuActions = useMemo<StudioMenuActions>(
    () => ({
      ...menuActions,
      onResetPanels: handleResetLayout,
      onOpenCustomizer: openCustomizer,
      onOpenCommandPalette: () => setPalette({ open: true, category: 'all' }),
      onOpenQuickInsert: () => setPalette({ open: true, category: 'insert' })
    }),
    [menuActions, handleResetLayout, openCustomizer]
  );

  const isFullscreenPublish = ribbonTab === 'publish';
  const effectivePanels = useMemo(
    () => (isFullscreenPublish ? { ...panels, toolbox: false, explorer: false, properties: false, output: false } : panels),
    [isFullscreenPublish, panels]
  );

  return (
    <div
      onContextMenu={(event) => {
        event.preventDefault();
        const editable = isEditableContextTarget(event.target);
        setEditMenu(editable ? { x: event.clientX, y: event.clientY, target: editable } : null);
      }}
      className="studio-shell-root h-full w-full flex flex-col overflow-hidden bg-studio-bg text-studio-text select-none"
    >
      {isFullscreenPublish && <NativeWindowBar appMode="studio" version={MOCHI_VERSIONS.studio.version} subtitle={documentName} />}
      {!isFullscreenPublish && (
        <StudioMenuBar
          documentName={documentName}
          isDirty={isDirty}
          actions={wrappedMenuActions}
          teamAccessory={teamAccessory}
          onCollaborate={onCollaborate}
          activePresetId={activePresetId}
          customLayouts={customLayouts}
          onApplyPreset={handleApplyPreset}
          onApplyCustomLayout={handleApplyCustomLayout}
        />
      )}
      {!isFullscreenPublish && ribbonMode !== 'hidden' && (
        <StudioRibbon
          activeTab={ribbonTab}
          onTab={onRibbonTab}
          actions={ribbonActions}
          compact={ribbonMode === 'compact'}
          onToggleCompact={() => updateTokens({ ribbonMode: ribbonMode === 'compact' ? 'full' : 'compact' })}
        />
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {!isFullscreenPublish && toolboxTab && onSelectToolboxTab && (
          <StudioActivityRail
            activeTab={toolboxTab}
            toolboxOpen={panels.toolbox}
            panels={panels}
            onSelectToolboxTab={onSelectToolboxTab}
            onTogglePanel={ribbonActions.onTogglePanel}
            onOpenProjectManager={menuActions.onOpenProjectManager}
            onOpenCustomizer={() => openCustomizer('tokens')}
          />
        )}

        <StudioDockContainer
          slots={slots}
          panels={effectivePanels}
          toolboxTab={toolboxTab}
          chromelessViewport={isFullscreenPublish}
          resetSignal={resetSignal}
          layoutOverride={layoutOverride}
          onLayoutChange={handleLayoutChange}
          onClosePanel={(panelId) => {
            if (panelId !== 'viewport' && panelId !== 'assets' && panels[panelId]) {
              ribbonActions.onTogglePanel(panelId);
            }
          }}
        />
      </div>

      {!isFullscreenPublish && <StudioStatusBar {...status} />}

      {palette.open && (
        <StudioCommandPalette
          open
          initialCategory={palette.category}
          onClose={() => setPalette((prev) => ({ ...prev, open: false }))}
          objects={objects}
          panels={panels}
          ribbonActions={ribbonActions}
          onSelectObject={onSelectObject}
          onFocusObject={onFocusObject}
          onSelectToolboxTab={onSelectToolboxTab}
          onRibbonTab={onRibbonTab}
          onOpenCustomizer={() => openCustomizer('layout')}
          onOpenProjectManager={menuActions.onOpenProjectManager}
          onResetLayout={handleResetLayout}
        />
      )}

      {customizer.open && (
        <StudioWorkspaceCustomizer
          open
          initialTab={customizer.tab}
          onClose={() => setCustomizer((prev) => ({ ...prev, open: false }))}
          activePresetId={activePresetId}
          panels={panels}
          customLayouts={customLayouts}
          onApplyPreset={handleApplyPreset}
          onApplyCustomLayout={handleApplyCustomLayout}
          onSaveCustomLayout={handleSaveCustomLayout}
          onDeleteCustomLayout={handleDeleteCustomLayout}
          onTogglePanel={ribbonActions.onTogglePanel}
          onResetLayout={handleResetLayout}
        />
      )}
      {editMenu && (
        <StudioEditableContextMenu
          x={editMenu.x}
          y={editMenu.y}
          target={editMenu.target}
          onClose={() => setEditMenu(null)}
        />
      )}
    </div>
  );
};
