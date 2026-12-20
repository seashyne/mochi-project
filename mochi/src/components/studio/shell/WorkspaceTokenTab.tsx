// Design Token customization tab inside StudioWorkspaceCustomizer:
// Live CSS token controls for color scheme, theme packs, accent RGB token,
// UI density, font scale, corner radius, and ribbon toolbar mode.

import React from 'react';
import { Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { useThemeStore, type MochiThemePreference } from '@/store/useThemeStore';
import {
  STUDIO_ACCENT_OPTIONS,
  useStudioUiTokens,
  type StudioDensity,
  type StudioFontSize,
  type StudioRadiusScale,
  type StudioRibbonMode
} from '@/store/useStudioUiTokens';
import { THEME_PRESETS } from '@/theme/themeCatalog';

function optionClass(active: boolean): string {
  return `flex-1 studio-control border text-center font-medium transition-studio-transform duration-fast ease-studio-out ${
    active
      ? 'border-studio-accent bg-studio-accent/20 text-studio-text font-semibold'
      : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
  }`;
}

export const WorkspaceTokenTab: React.FC = () => {
  const { t, lang, setLang } = useI18n();
  const preference = useThemeStore((s) => s.preference);
  const activePresetId = useThemeStore((s) => s.activePresetId);
  const ownedPresetIds = useThemeStore((s) => s.ownedPresetIds);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);
  const selectPreset = useThemeStore((s) => s.selectPreset);

  const density = useStudioUiTokens((s) => s.density);
  const fontSize = useStudioUiTokens((s) => s.fontSize);
  const radius = useStudioUiTokens((s) => s.radius);
  const accent = useStudioUiTokens((s) => s.accent);
  const ribbonMode = useStudioUiTokens((s) => s.ribbonMode);
  const updateTokens = useStudioUiTokens((s) => s.updateTokens);
  const resetTokens = useStudioUiTokens((s) => s.resetTokens);

  const ownedPresets = THEME_PRESETS.filter((preset) => ownedPresetIds.includes(preset.id));

  const schemeOptions: { id: MochiThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: 'dark', label: t.pages.themeDark, icon: <Moon className="w-3.5 h-3.5" /> },
    { id: 'light', label: t.pages.themeLight, icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'system', label: t.pages.themeSystem, icon: <Monitor className="w-3.5 h-3.5" /> }
  ];

  const densityOptions: { id: StudioDensity; label: string }[] = [
    { id: 'compact', label: 'Compact' },
    { id: 'default', label: 'Standard' },
    { id: 'comfortable', label: 'Comfortable' }
  ];

  const fontOptions: { id: StudioFontSize; label: string }[] = [
    { id: 'sm', label: '92%' },
    { id: 'md', label: '100%' },
    { id: 'lg', label: '112%' },
    { id: 'xl', label: '122%' }
  ];

  const radiusOptions: { id: StudioRadiusScale; label: string }[] = [
    { id: 'sharp', label: 'Sharp' },
    { id: 'default', label: 'Standard' },
    { id: 'round', label: 'Rounded' }
  ];

  const ribbonOptions: { id: StudioRibbonMode; label: string }[] = [
    { id: 'full', label: 'Full' },
    { id: 'compact', label: 'Compact' },
    { id: 'hidden', label: 'Hidden' }
  ];

  const langOptions: { id: 'th' | 'en' | 'ja' | 'zh' | 'id'; label: string }[] = [
    { id: 'th', label: 'ไทย' },
    { id: 'en', label: 'English' },
    { id: 'ja', label: '日本語' },
    { id: 'zh', label: '中文' },
    { id: 'id', label: 'Indonesia' }
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-studio-muted">
          {t.pages.appearance}
        </span>
        <button
          type="button"
          onClick={resetTokens}
          className="flex items-center gap-1.5 studio-control border border-studio-border bg-studio-card text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.pages.tokenResetBtn}</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        {schemeOptions.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={preference === item.id}
            onClick={() => setThemePreference(item.id)}
            className={`${optionClass(preference === item.id)} flex items-center justify-center gap-1.5`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <section className="space-y-1.5">
        <div className="text-xs font-medium text-studio-muted">{t.pages.languageLabel}</div>
        <div className="grid grid-cols-5 gap-1.5">
          {langOptions.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={lang === item.id}
              onClick={() => setLang(item.id)}
              className={optionClass(lang === item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-1.5">
        <div className="text-xs font-medium text-studio-muted">{t.pages.themePresetLabel}</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {ownedPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={activePresetId === preset.id}
              onClick={() => selectPreset(preset.id)}
              className={`flex items-center gap-2 studio-control border transition-studio-transform duration-fast ease-studio-out ${
                activePresetId === preset.id
                  ? 'border-studio-accent bg-studio-accent/20 text-studio-text font-semibold'
                  : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              <span
                className="w-3 h-3 rounded-full shrink-0 border border-studio-border"
                style={{ backgroundColor: preset.palette.accent }}
              />
              <span className="truncate">{preset.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 pt-3 border-t border-studio-border">
        <div className="text-xs font-medium text-studio-muted">{t.pages.tokenAccentLabel}</div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {STUDIO_ACCENT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={accent === opt.id}
              onClick={() => updateTokens({ accent: opt.id })}
              className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-[var(--studio-radius-control)] border text-[11px] transition-studio-transform duration-fast ease-studio-out ${
                accent === opt.id
                  ? 'border-studio-accent bg-studio-accent/20 text-studio-text font-semibold'
                  : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              <span
                className="w-4 h-4 rounded-full border border-studio-border"
                style={{ backgroundColor: `rgb(${opt.swatchRgb})` }}
              />
              <span className="truncate max-w-full">{opt.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-studio-border">
        <section className="space-y-1.5">
          <div className="text-xs font-medium text-studio-muted">{t.pages.tokenDensityLabel}</div>
          <div className="flex items-center gap-1.5">
            {densityOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={density === opt.id}
                onClick={() => updateTokens({ density: opt.id })}
                className={optionClass(density === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <div className="text-xs font-medium text-studio-muted">{t.pages.tokenFontSizeLabel}</div>
          <div className="flex items-center gap-1.5">
            {fontOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={fontSize === opt.id}
                onClick={() => updateTokens({ fontSize: opt.id })}
                className={`${optionClass(fontSize === opt.id)} tabular-nums`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <div className="text-xs font-medium text-studio-muted">{t.pages.tokenRadiusLabel}</div>
          <div className="flex items-center gap-1.5">
            {radiusOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={radius === opt.id}
                onClick={() => updateTokens({ radius: opt.id })}
                className={optionClass(radius === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <div className="text-xs font-medium text-studio-muted">{t.pages.tokenRibbonLabel}</div>
          <div className="flex items-center gap-1.5">
            {ribbonOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={ribbonMode === opt.id}
                onClick={() => updateTokens({ ribbonMode: opt.id })}
                className={optionClass(ribbonMode === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
