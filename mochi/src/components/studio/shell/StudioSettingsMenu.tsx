// Studio settings popover: appearance, dock visibility and the shortcut sheet.
// Anchored to the title-bar overflow button; closes on outside click or Escape.

import React, { useEffect, useRef } from 'react';
import { Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { useThemeStore, type MochiThemePreference } from '@/store/useThemeStore';
import { THEME_PRESETS, type ThemePresetId } from '@/theme/themeCatalog';
import type { StudioPanelName } from './ribbonTypes';

export interface StudioSettingsMenuProps {
  onClose: () => void;
  /** Trigger element: clicks on it are handled by the trigger, not treated as outside. */
  anchorRef?: React.RefObject<HTMLElement | null>;
  panels: Record<StudioPanelName, boolean>;
  onTogglePanel: (panel: StudioPanelName) => void;
  onResetPanels: () => void;
  ownedPresetIds?: ThemePresetId[];
}

/** Panel labels match the ribbon captions, so both surfaces read the same. */
const PANEL_LABELS: { id: StudioPanelName; label: string }[] = [
  { id: 'toolbox', label: 'Toolbox' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'properties', label: 'Properties' },
  { id: 'output', label: 'Output' }
];

const SHORTCUTS = [
  'W / E / R',
  'Ctrl + Z',
  'Ctrl + Y',
  'Ctrl + D',
  'Ctrl + G',
  'Del',
  'F',
  'Ctrl + /',
  'Esc'
];

export const StudioSettingsMenu: React.FC<StudioSettingsMenuProps> = ({
  onClose,
  anchorRef,
  panels,
  onTogglePanel,
  onResetPanels,
  ownedPresetIds: ownedPresetIdsProp
}) => {
  const { t } = useI18n();
  const preference = useThemeStore((state) => state.preference);
  const activePresetId = useThemeStore((state) => state.activePresetId);
  const ownedPresetIds = useThemeStore((state) => state.ownedPresetIds);
  const setThemePreference = useThemeStore((state) => state.setThemePreference);
  const selectPreset = useThemeStore((state) => state.selectPreset);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || anchorRef?.current?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Keep the editor's Escape handlers (clear selection, stop play) out of it.
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, anchorRef]);

  const themeButton = (id: MochiThemePreference, label: string, icon: React.ReactNode) => (
    <button
      key={id}
      type="button"
      onClick={() => setThemePreference(id)}
      aria-pressed={preference === id}
      className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 rounded-[3px] border text-[11px] transition-colors ${
        preference === id
          ? 'border-studio-accent bg-studio-accent/20 text-studio-text'
          : 'border-studio-border text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );

  const effectiveOwnedIds = ownedPresetIdsProp ?? ownedPresetIds;
  const ownedPresets = THEME_PRESETS.filter((preset) => effectiveOwnedIds.includes(preset.id));

  return (
    <div
      ref={rootRef}
      className="absolute end-1 top-full mt-1 w-64 p-2 rounded-md bg-studio-panel border border-studio-border shadow-xl z-50 space-y-2"
    >
      <div className="text-[10px] font-bold uppercase tracking-wider text-studio-muted">
        {t.pages.studioSettings}
      </div>

      <div className="space-y-1.5">
        <div className="text-[9px] font-mono uppercase tracking-wider text-studio-muted/80">
          {t.pages.appearance}
        </div>
        <div className="flex items-center gap-1">
          {themeButton('dark', t.pages.themeDark, <Moon className="w-3 h-3 shrink-0" />)}
          {themeButton('light', t.pages.themeLight, <Sun className="w-3 h-3 shrink-0" />)}
          {themeButton('system', t.pages.themeSystem, <Monitor className="w-3 h-3 shrink-0" />)}
        </div>
        <div className="pt-1 space-y-1">
          <div className="text-[9px] font-mono uppercase tracking-wider text-studio-muted/80">
            {t.pages.themePresetLabel}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {ownedPresets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 px-1.5 py-1 rounded-[3px] border text-[10px] transition-colors ${
                    active
                      ? 'border-studio-accent bg-studio-accent/15 text-studio-text'
                      : 'border-studio-border text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
                  }`}
                >
                  <span
                    className="mochi-theme-swatch w-2.5 h-2.5 rounded-full shrink-0 border border-studio-border"
                    style={{ backgroundColor: preset.palette.accent }}
                  />
                  <span className="truncate">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-1 pt-1 border-t border-studio-border/60">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-mono uppercase tracking-wider text-studio-muted/80">
            {t.pages.panelLayout}
          </span>
          <button
            type="button"
            onClick={onResetPanels}
            className="flex items-center gap-1 text-[10px] text-studio-muted hover:text-studio-text transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.pages.resetPanels}</span>
          </button>
        </div>
        {PANEL_LABELS.map((panel) => (
          <button
            key={panel.id}
            type="button"
            onClick={() => onTogglePanel(panel.id)}
            aria-pressed={panels[panel.id]}
            className="w-full flex items-center gap-2 px-1 py-0.5 rounded-[3px] text-[11px] text-studio-text hover:bg-studio-card/60 transition-colors"
          >
            <span
              className={`w-3 h-3 rounded-[2px] border flex items-center justify-center ${
                panels[panel.id]
                  ? 'border-studio-accent bg-studio-accent/30'
                  : 'border-studio-border bg-studio-bg'
              }`}
            >
              {panels[panel.id] && <Check className="w-2.5 h-2.5 text-studio-text" />}
            </span>
            <span>{panel.label}</span>
          </button>
        ))}
      </div>

      <div className="space-y-1 pt-1 border-t border-studio-border/60">
        <div className="text-[9px] font-mono uppercase tracking-wider text-studio-muted/80">
          {t.pages.shortcutsTitle}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {SHORTCUTS.map((keys) => (
            <span
              key={keys}
              className="px-1 py-0.5 rounded-[2px] bg-studio-bg border border-studio-border text-[9px] font-mono text-studio-muted text-center truncate"
            >
              {keys}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
