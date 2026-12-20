// Customize tab: live in-game owned Theme Pack switcher, HUD scale, clean-HUD visibility switches, Fullscreen & Language

import React from 'react';
import { Palette, Check, Maximize2, Minimize2, Globe, Monitor } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { Language } from '../../i18n/types';
import type { GameSettingsValues, HudScaleMode } from '../../store/useGameSettingsStore';
import { useThemeStore } from '../../store/useThemeStore';
import { THEME_PRESETS } from '../../theme/themeCatalog';
import { SettingsSwitchRow } from './PlayerGraphicsPanel';

export interface PlayerCustomizePanelProps {
  settings: GameSettingsValues;
  isFullscreen: boolean;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
  onToggleFullscreen: () => void;
}

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'th', label: 'TH' },
  { code: 'ja', label: 'JA' },
  { code: 'zh', label: 'ZH' },
  { code: 'id', label: 'ID' }
];

export const PlayerCustomizePanel: React.FC<PlayerCustomizePanelProps> = ({
  settings,
  isFullscreen,
  onUpdate,
  onToggleFullscreen
}) => {
  const { t, lang, setLang } = useI18n();
  const activePresetId = useThemeStore((s) => s.activePresetId);
  const ownedPresetIds = useThemeStore((s) => s.ownedPresetIds);
  const selectPreset = useThemeStore((s) => s.selectPreset);

  const ownedPresets = THEME_PRESETS.filter((p) => ownedPresetIds.includes(p.id));
  const hudScales: { id: HudScaleMode; label: string }[] = [
    { id: 'compact', label: t.pages.customizeScaleCompact },
    { id: 'standard', label: t.pages.customizeScaleStandard },
    { id: 'large', label: t.pages.customizeScaleLarge }
  ];

  return (
    <div className="space-y-4">
      {/* Owned Theme Pack Live Switcher */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2.5">
        <div className="flex items-start gap-2">
          <Palette className="w-4 h-4 mochi-hud-accent-text mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-xs font-extrabold mochi-hud-text">{t.pages.customizeThemeTitle}</div>
            <p className="text-[11px] mochi-hud-text-sub">{t.pages.customizeThemeHint}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {ownedPresets.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                aria-pressed={active}
                className={`p-2 rounded-xl border text-start transition-mochi-ui ${
                  active
                    ? 'border-[color:var(--player-accent)] bg-[color:var(--player-hover)] shadow-sm'
                    : 'border-[color:var(--player-hud-border)] bg-[color:var(--player-hover)] mochi-hud-hover-strong'
                }`}
              >
                <div
                  className="h-5 rounded-lg mb-1.5 flex items-center justify-end px-1.5"
                  style={{
                    background: `linear-gradient(135deg, ${preset.palette.bg} 0%, ${preset.palette.accent} 100%)`
                  }}
                >
                  {active && <Check className="w-3 h-3 text-[color:var(--player-on-accent)] drop-shadow" aria-hidden="true" />}
                </div>
                <div className="text-[11px] font-bold mochi-hud-text truncate">{preset.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* HUD Scale & Display Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2">
          <span className="inline-flex items-center gap-2 text-xs font-bold mochi-hud-text">
            <Monitor className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            <span>{t.pages.customizeHudScale}</span>
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {hudScales.map((scale) => (
              <button
                key={scale.id}
                type="button"
                onClick={() => onUpdate({ hudScale: scale.id })}
                aria-pressed={settings.hudScale === scale.id}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  settings.hudScale === scale.id
                    ? 'mochi-hud-accent-btn'
                    : 'bg-[color:var(--player-hover)] mochi-hud-text-sub mochi-hud-hover-strong'
                }`}
              >
                {scale.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] hover:border-[color:var(--player-accent)] text-start transition-colors"
        >
          <span className="flex items-center gap-2.5 text-xs font-semibold mochi-hud-text">
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
            )}
            <span>{isFullscreen ? t.pages.displayWindowed : t.pages.displayFullscreen}</span>
          </span>
          <span className="text-[11px] font-bold mochi-hud-accent-text">
            {isFullscreen ? t.pages.displayWindowed : t.pages.displayFullscreen}
          </span>
        </button>
      </div>

      {/* Viewport Declutter & Accessibility Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SettingsSwitchRow
          id="mochi-cust-perf"
          label={t.pages.graphicsPerfStats}
          checked={settings.showPerfStats}
          onChange={(checked) => onUpdate({ showPerfStats: checked })}
        />
        <SettingsSwitchRow
          id="mochi-cust-hints"
          label={t.pages.customizeShowControlHints}
          checked={settings.showControlHints}
          onChange={(checked) => onUpdate({ showControlHints: checked })}
        />
        <SettingsSwitchRow
          id="mochi-cust-console"
          label={t.pages.customizeShowDevConsole}
          checked={settings.showDevConsole}
          onChange={(checked) => onUpdate({ showDevConsole: checked })}
        />
        <SettingsSwitchRow
          id="mochi-cust-motion"
          label={t.pages.customizeReduceMotion}
          checked={settings.reduceMotion}
          onChange={(checked) => onUpdate({ reduceMotion: checked })}
        />
      </div>

      {/* Language Selector */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold mochi-hud-text">
          <Globe className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          <span>{t.pages.languageLabel}</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {LANGUAGES.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setLang(item.code)}
              aria-pressed={lang === item.code}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                lang === item.code ? 'mochi-hud-accent-btn' : 'bg-[color:var(--player-hover)] mochi-hud-text-sub mochi-hud-hover-strong'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
