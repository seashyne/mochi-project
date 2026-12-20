// Modern 2-pane native <dialog> Settings & Workspace Center for Mochi Studio.
// Unifies Workspace Layout Presets, Theme & Language Design Tokens, Live Editor
// Preferences (Camera / Grid / Snap / Auto-Save), and Keyboard Shortcuts.

import React, { useEffect, useId, useRef, useState } from 'react';
import { Keyboard, LayoutDashboard, Palette, SlidersHorizontal, X } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import type {
  CustomSavedLayout,
  WorkspaceLayoutPreset,
  WorkspacePresetId
} from '../layout/layoutPresets';
import type { StudioPanelName } from './ribbonTypes';
import { WorkspaceLayoutTab } from './WorkspaceLayoutTab';
import { WorkspaceTokenTab } from './WorkspaceTokenTab';
import { WorkspacePrefsTab } from './WorkspacePrefsTab';
import { WorkspaceShortcutsTab } from './WorkspaceShortcutsTab';

export type CustomizerTab = 'layout' | 'tokens' | 'preferences' | 'shortcuts';

export interface StudioWorkspaceCustomizerProps {
  open: boolean;
  initialTab?: CustomizerTab;
  onClose: () => void;
  activePresetId: WorkspacePresetId | null;
  panels: Record<StudioPanelName, boolean>;
  customLayouts: CustomSavedLayout[];
  onApplyPreset: (preset: WorkspaceLayoutPreset) => void;
  onApplyCustomLayout: (saved: CustomSavedLayout) => void;
  onSaveCustomLayout: (name: string) => void;
  onDeleteCustomLayout: (id: string) => void;
  onTogglePanel: (panel: StudioPanelName) => void;
  onResetLayout: () => void;
}

export const StudioWorkspaceCustomizer: React.FC<StudioWorkspaceCustomizerProps> = ({
  open,
  initialTab = 'layout',
  onClose,
  activePresetId,
  panels,
  customLayouts,
  onApplyPreset,
  onApplyCustomLayout,
  onSaveCustomLayout,
  onDeleteCustomLayout,
  onTogglePanel,
  onResetLayout
}) => {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<CustomizerTab>(initialTab);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for <dialog closedby="any"> using press+release outside check.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined') return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => { pressedOutside = isOutside(e); };
    const onUp = (e: PointerEvent) => { if (pressedOutside && isOutside(e)) dialog.close(); };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!open) return null;

  const navItems: { id: CustomizerTab; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'layout', label: t.pages.workspaceTabLayout, desc: 'Modes & Docks', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'tokens', label: t.pages.workspaceTabTokens, desc: 'Theme & Language', icon: <Palette className="w-4 h-4" /> },
    { id: 'preferences', label: 'Editor & Controls', desc: 'Camera, Grid, Save', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'shortcuts', label: t.pages.shortcutsTitle, desc: 'Keybindings', icon: <Keyboard className="w-4 h-4" /> }
  ];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="studio-dialog"
    >
      <div className="flex flex-col max-h-[84vh]">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-studio-border bg-studio-ribbon shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-studio-accent/18 border border-studio-accent/40 flex items-center justify-center text-studio-accent shrink-0">
              <LayoutDashboard className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="text-sm font-bold text-studio-text truncate">
                {t.pages.customizeWorkspaceTitle}
              </h2>
              <p className="text-[11px] text-studio-muted truncate">
                Workspace modes, appearance tokens, camera, snapping &amp; auto-save
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-[var(--studio-radius-control)] text-studio-muted hover:text-studio-text hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          <nav
            aria-label="Studio settings sections"
            className="sm:w-48 shrink-0 p-2 border-b sm:border-b-0 sm:border-e border-studio-border/70 bg-studio-surface/65 flex sm:flex-col gap-1 overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`studio-customizer-tab-${item.id}`}
                  aria-pressed={active}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--studio-radius-control)] border text-start transition-studio-transform duration-fast ease-studio-out shrink-0 ${
                    active
                      ? 'border-studio-accent/55 bg-studio-accent/16 text-studio-text font-semibold shadow-sm'
                      : 'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                  }`}
                >
                  <span className={active ? 'text-studio-accent' : 'text-studio-muted'}>{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-xs leading-tight truncate">{item.label}</span>
                    <span className="hidden sm:block text-[10px] font-normal text-studio-muted truncate">
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4">
            {tab === 'layout' && (
              <WorkspaceLayoutTab
                activePresetId={activePresetId}
                panels={panels}
                customLayouts={customLayouts}
                onApplyPreset={onApplyPreset}
                onApplyCustomLayout={onApplyCustomLayout}
                onSaveCustomLayout={onSaveCustomLayout}
                onDeleteCustomLayout={onDeleteCustomLayout}
                onTogglePanel={onTogglePanel}
                onResetLayout={onResetLayout}
              />
            )}
            {tab === 'tokens' && <WorkspaceTokenTab />}
            {tab === 'preferences' && <WorkspacePrefsTab />}
            {tab === 'shortcuts' && <WorkspaceShortcutsTab />}
          </div>
        </div>
      </div>
    </dialog>
  );
};
