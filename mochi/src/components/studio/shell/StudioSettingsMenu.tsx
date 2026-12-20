// Modern Studio quick-settings popover: appearance, theme packs, language,
// quick viewport/autosave toggles, dock visibility, and shortcuts.

import React, { useEffect, useRef } from 'react';
import { Check, Monitor, Moon, RotateCcw, SlidersHorizontal, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { useThemeStore, type MochiThemePreference } from '@/store/useThemeStore';
import { useStudioPreferences } from '@/store/useStudioPreferences';
import { THEME_PRESETS, type ThemePresetId } from '@/theme/themeCatalog';
import type { StudioPanelName } from './ribbonTypes';
import type { CustomizerTab } from './StudioWorkspaceCustomizer';

export interface StudioSettingsMenuProps {
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  panels: Record<StudioPanelName, boolean>;
  onTogglePanel: (panel: StudioPanelName) => void;
  onResetPanels: () => void;
  onOpenCustomizer?: (tab?: CustomizerTab) => void;
  ownedPresetIds?: ThemePresetId[];
}

const PANEL_LABELS: { id: StudioPanelName; label: string }[] = [
  { id: 'toolbox', label: 'Toolbox' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'properties', label: 'Properties' },
  { id: 'output', label: 'Output' }
];

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'W / E / R', label: 'Gizmos' },
  { keys: 'Ctrl + Z', label: 'Undo' },
  { keys: 'Ctrl + Y', label: 'Redo' },
  { keys: 'Ctrl + D', label: 'Duplicate' },
  { keys: 'Ctrl + G', label: 'Group' },
  { keys: 'F', label: 'Focus' },
  { keys: 'Ctrl + K', label: 'Search' },
  { keys: 'Del', label: 'Delete' },
  { keys: 'Esc', label: 'Cancel' }
];

const LANGS: { id: 'th' | 'en' | 'ja' | 'zh' | 'id'; label: string }[] = [
  { id: 'th', label: 'TH' },
  { id: 'en', label: 'EN' },
  { id: 'ja', label: 'JA' },
  { id: 'zh', label: 'ZH' },
  { id: 'id', label: 'ID' }
];

export const StudioSettingsMenu: React.FC<StudioSettingsMenuProps> = ({
  onClose,
  anchorRef,
  panels,
  onTogglePanel,
  onResetPanels,
  onOpenCustomizer,
  ownedPresetIds: ownedPresetIdsProp
}) => {
  const { t, lang, setLang } = useI18n();
  const preference = useThemeStore((state) => state.preference);
  const activePresetId = useThemeStore((state) => state.activePresetId);
  const ownedPresetIds = useThemeStore((state) => state.ownedPresetIds);
  const setThemePreference = useThemeStore((state) => state.setThemePreference);
  const selectPreset = useThemeStore((state) => state.selectPreset);
  const showGrid = useStudioPreferences((s) => s.showGrid);
  const autosaveEnabled = useStudioPreferences((s) => s.autosaveEnabled);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || anchorRef?.current?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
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
      className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
        preference === id
          ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-semibold'
          : 'border-studio-border/70 text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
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
      className="absolute end-1 top-full mt-1.5 w-72 p-3 rounded-xl bg-studio-panel border border-studio-border shadow-2xl z-50 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-studio-text">{t.pages.studioSettings}</span>
        {onOpenCustomizer && (
          <button
            type="button"
            onClick={() => onOpenCustomizer('preferences')}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-accent/16 border border-studio-accent/45 text-[11px] font-semibold text-studio-accent hover:bg-studio-accent/25 transition-studio-transform duration-fast ease-studio-out"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{t.pages.customizeWorkspaceBtn}</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="text-[11px] font-medium text-studio-muted">{t.pages.appearance}</div>
        <div className="flex items-center gap-1">
          {themeButton('dark', t.pages.themeDark, <Moon className="w-3 h-3 shrink-0" />)}
          {themeButton('light', t.pages.themeLight, <Sun className="w-3 h-3 shrink-0" />)}
          {themeButton('system', t.pages.themeSystem, <Monitor className="w-3 h-3 shrink-0" />)}
        </div>
        <div className="space-y-1">
          <div className="text-[10px] font-medium text-studio-muted">{t.pages.themePresetLabel}</div>
          <div className="grid grid-cols-2 gap-1">
            {ownedPresets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition-studio-transform duration-fast ease-studio-out ${
                    active
                      ? 'border-studio-accent bg-studio-accent/16 text-studio-text font-semibold'
                      : 'border-studio-border/60 text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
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

      <div className="pt-2 border-t border-studio-border/50 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-studio-muted">{t.pages.languageLabel}</span>
          <div className="flex items-center gap-1">
            {LANGS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={lang === item.id}
                onClick={() => setLang(item.id)}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out ${
                  lang === item.id
                    ? 'bg-studio-accent/20 text-studio-accent'
                    : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            aria-pressed={showGrid}
            onClick={() => updatePreferences({ showGrid: !showGrid })}
            className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
              showGrid
                ? 'border-studio-accent/55 bg-studio-accent/15 text-studio-text'
                : 'border-studio-border/60 text-studio-muted hover:text-studio-text'
            }`}
          >
            Grid: {showGrid ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            aria-pressed={autosaveEnabled}
            onClick={() => updatePreferences({ autosaveEnabled: !autosaveEnabled })}
            className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
              autosaveEnabled
                ? 'border-studio-success/55 bg-studio-success/15 text-studio-success'
                : 'border-studio-border/60 text-studio-muted hover:text-studio-text'
            }`}
          >
            Auto-Save: {autosaveEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-studio-border/50">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-studio-muted">{t.pages.panelLayout}</span>
          <button
            type="button"
            onClick={onResetPanels}
            className="flex items-center gap-1 text-[11px] text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.pages.resetPanels}</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {PANEL_LABELS.map((panel) => (
            <button
              key={panel.id}
              type="button"
              onClick={() => onTogglePanel(panel.id)}
              aria-pressed={panels[panel.id]}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition-studio-transform duration-fast ease-studio-out ${
                panels[panel.id]
                  ? 'border-studio-accent/45 bg-studio-accent/12 text-studio-text font-medium'
                  : 'border-studio-border/50 text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-[3px] border flex items-center justify-center shrink-0 ${
                  panels[panel.id]
                    ? 'border-studio-accent bg-studio-accent/30'
                    : 'border-studio-border bg-studio-bg'
                }`}
              >
                {panels[panel.id] && <Check className="w-2.5 h-2.5 text-studio-text" />}
              </span>
              <span className="truncate">{panel.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-studio-border/50">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-studio-muted">{t.pages.shortcutsTitle}</span>
          {onOpenCustomizer && (
            <button
              type="button"
              onClick={() => onOpenCustomizer('shortcuts')}
              className="text-[10px] text-studio-accent hover:underline"
            >
              View all
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              title={item.label}
              className="px-1.5 py-1 rounded-md bg-studio-bg border border-studio-border/70 text-center"
            >
              <div className="text-[10px] font-medium text-studio-text truncate">{item.keys}</div>
              <div className="text-[9px] text-studio-muted truncate">{item.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
