// Studio top title bar: File/Edit/View/Test menus, central Global Search (Ctrl+K),
// always-on Undo/Redo/Save/Playtest controls, and workspace utilities.

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  HelpCircle,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Share2,
  Undo2
} from 'lucide-react';
import { StudioSettingsMenu } from './StudioSettingsMenu';
import { StudioMenuBarDropdowns } from './StudioMenuBarDropdowns';
import { WorkspaceModeMenu } from './WorkspaceModeMenu';
import { buildStudioMenus, type StudioMenuActions } from './menuBarCatalog';
import type {
  CustomSavedLayout,
  WorkspaceLayoutPreset,
  WorkspacePresetId
} from '../layout/layoutPresets';
import { MochiBrandMark } from '../../common/MochiBrandMark';
import { NativeWindowControls } from '../../common/NativeWindowBar';
import { startNativeWindowDrag, toggleMaximizeNativeWindow } from '@/native/tauriWindowBridge';

export type { StudioMenuActions } from './menuBarCatalog';

export interface StudioMenuBarProps {
  documentName: string;
  isDirty?: boolean;
  actions: StudioMenuActions;
  teamAccessory?: React.ReactNode;
  onCollaborate?: () => void;
  activePresetId?: WorkspacePresetId | null;
  customLayouts?: CustomSavedLayout[];
  onApplyPreset?: (preset: WorkspaceLayoutPreset) => void;
  onApplyCustomLayout?: (saved: CustomSavedLayout) => void;
}

export const StudioMenuBar: React.FC<StudioMenuBarProps> = ({
  documentName,
  isDirty = false,
  actions,
  teamAccessory,
  onCollaborate,
  activePresetId,
  customLayouts,
  onApplyPreset,
  onApplyCustomLayout
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);
  const settingsTriggerRef = useRef<HTMLSpanElement | null>(null);
  const menus = buildStudioMenus(actions);

  useEffect(() => {
    if (!openMenu) return undefined;
    const handlePointer = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) setOpenMenu(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const handleBarDrag = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.detail >= 2) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, nav, a')) return;
    void startNativeWindowDrag();
  };

  return (
    <div
      ref={barRef}
      data-tauri-drag-region
      onMouseDown={handleBarDrag}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement | null)?.closest('button, input, nav, a')) return;
        void toggleMaximizeNativeWindow();
      }}
      className="relative z-40 flex items-center justify-between gap-2 h-10 ps-2.5 bg-studio-ribbon border-b border-studio-border/40 shrink-0"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="flex items-center gap-1 pe-1">
          <MochiBrandMark size={19} variant="studio" />
          <button
            type="button"
            onClick={actions.onOpenProjectManager}
            title="Open Project File Manager, Switch Projects & Snapshots"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-xs font-semibold text-studio-text hover:text-studio-accent hover:bg-studio-card/70 whitespace-nowrap transition-studio-transform duration-fast ease-studio-out max-w-[180px]"
          >
            <span className="truncate">
              {documentName}
              {isDirty ? ' *' : ''}
            </span>
            <ChevronDown className="w-3 h-3 text-studio-muted shrink-0" />
          </button>
          <span className="text-[11px] text-studio-muted/75 whitespace-nowrap hidden xl:inline">
            Mochi Studio
          </span>
        </div>

        <StudioMenuBarDropdowns menus={menus} openMenu={openMenu} onToggleMenu={setOpenMenu} />
      </div>

      {actions.onOpenCommandPalette && (
        <div className="flex items-center gap-1 flex-1 max-w-md mx-2 min-w-0">
          <button
            type="button"
            data-testid="studio-global-search-trigger"
            onClick={actions.onOpenCommandPalette}
            title="Search objects, insert parts, or run commands (Ctrl+K)"
            className="flex-1 min-w-0 h-7 px-2.5 rounded-[var(--studio-radius-control)] bg-studio-bg/80 border border-studio-border/50 hover:border-studio-border hover:bg-studio-bg text-studio-muted hover:text-studio-text flex items-center justify-between gap-2 text-xs transition-studio-transform duration-fast ease-studio-out"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
              <span className="truncate">Search objects, parts, commands...</span>
            </span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-studio-card text-[10px] font-medium text-studio-muted shrink-0">
              Ctrl+K
            </kbd>
          </button>
          {actions.onOpenQuickInsert && (
            <button
              type="button"
              data-testid="studio-quick-insert-trigger"
              onClick={actions.onOpenQuickInsert}
              title="Quick Insert Part or Component (Ctrl+I)"
              aria-label="Quick Insert"
              className="h-7 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/70 hover:bg-studio-card text-studio-text flex items-center gap-1 text-xs font-medium transition-studio-transform duration-fast ease-studio-out shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-studio-accent" />
              <span className="hidden lg:inline">Insert</span>
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 shrink-0">
        {actions.onUndo && (
          <div className="hidden md:flex items-center gap-0.5">
            <button
              type="button"
              disabled={!actions.canUndo}
              onClick={actions.onUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/60 disabled:opacity-30 transition-studio-transform duration-fast ease-studio-out"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!actions.canRedo}
              onClick={actions.onRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/60 disabled:opacity-30 transition-studio-transform duration-fast ease-studio-out"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {actions.onSave && (
          <button
            type="button"
            data-testid="studio-topbar-save"
            onClick={actions.onSave}
            title="Save Project (Ctrl+S)"
            className={`h-7 px-2.5 rounded-[var(--studio-radius-control)] flex items-center gap-1.5 text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
              isDirty
                ? 'bg-studio-accent/15 text-studio-accent hover:bg-studio-accent/25'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Save</span>
          </button>
        )}

        {actions.onPlaytest && (
          <button
            type="button"
            data-testid="studio-topbar-play"
            onClick={actions.onPlaytest}
            title="Start Playtest (F5)"
            className="h-7 px-3 rounded-[var(--studio-radius-control)] bg-studio-success hover:bg-studio-success/90 text-studio-on-accent flex items-center gap-1.5 text-xs font-semibold shadow-sm transition-studio-transform duration-fast ease-studio-out"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play</span>
          </button>
        )}

        {teamAccessory}
        {actions.onOpenCustomizer && (
          <WorkspaceModeMenu
            activePresetId={activePresetId}
            customLayouts={customLayouts}
            onApplyPreset={onApplyPreset}
            onApplyCustomLayout={onApplyCustomLayout}
            onOpenCustomizer={actions.onOpenCustomizer}
          />
        )}
        {onCollaborate && (
          <button
            type="button"
            onClick={onCollaborate}
            className="h-7 flex items-center gap-1.5 px-2.5 rounded-[var(--studio-radius-control)] bg-studio-accent/15 text-studio-accent text-xs font-semibold hover:bg-studio-accent/25 transition-studio-transform duration-fast ease-studio-out"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Collaborate</span>
          </button>
        )}
        <span ref={settingsTriggerRef} className="flex items-center gap-0.5">
          <button
            type="button"
            title="Studio settings and shortcuts"
            aria-label="Studio settings"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/60 transition-studio-transform duration-fast ease-studio-out"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Studio settings"
            aria-label="More"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/60 transition-studio-transform duration-fast ease-studio-out"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </span>
        <NativeWindowControls compact />
      </div>
      {settingsOpen && actions.onResetPanels && (
        <StudioSettingsMenu
          onClose={() => setSettingsOpen(false)}
          anchorRef={settingsTriggerRef}
          panels={actions.panels ?? { toolbox: true, explorer: true, properties: true, output: true }}
          onTogglePanel={(panel) => actions.onTogglePanel?.(panel)}
          onResetPanels={actions.onResetPanels}
          onOpenCustomizer={(targetTab) => {
            setSettingsOpen(false);
            actions.onOpenCustomizer?.(targetTab);
          }}
        />
      )}
    </div>
  );
};
