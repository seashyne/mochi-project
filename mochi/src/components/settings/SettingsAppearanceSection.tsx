// Polished Appearance, Owned Theme Visual Cards, Language, Motion Switch, and Device Preferences

import React from 'react';
import { Check, Info, Monitor, Moon, Palette, Sun, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { Language, SUPPORTED_LANGUAGES } from '../../i18n/types';
import { usePreferenceStore } from '../../store/usePreferenceStore';
import { useSocialStore } from '../../store/useSocialStore';
import { useThemeStore } from '../../store/useThemeStore';
import { THEME_PRESETS } from '../../theme/themeCatalog';
import { formatVersionBadge, getActiveAppVersion } from '../../config/version';

export interface SettingsAppearanceSectionProps {
  mode: 'preferences' | 'system';
  onOpenThemeStore?: () => void;
}

export const SettingsAppearanceSection: React.FC<SettingsAppearanceSectionProps> = ({
  mode,
  onOpenThemeStore
}) => {
  const { t, lang, setLang } = useI18n();
  const p = t.pages;
  const theme = useThemeStore((state) => state.theme);
  const preference = useThemeStore((state) => state.preference);
  const activePresetId = useThemeStore((state) => state.activePresetId);
  const ownedPresetIds = useThemeStore((state) => state.ownedPresetIds);
  const setThemePreference = useThemeStore((state) => state.setThemePreference);
  const selectPreset = useThemeStore((state) => state.selectPreset);
  const reduceMotion = usePreferenceStore((state) => state.reduceMotion);
  const setReduceMotion = usePreferenceStore((state) => state.setReduceMotion);
  const density = usePreferenceStore((state) => state.density);
  const setDensity = usePreferenceStore((state) => state.setDensity);
  const resetSocial = useSocialStore((state) => state.resetSocial);
  const [cleared, setCleared] = React.useState(false);

  const clearLocalData = () => {
    try {
      localStorage.removeItem('mochi_theme');
      localStorage.removeItem('mochi_theme_preset_v1');
      localStorage.removeItem('mochi_preferences_v1');
    } catch {
      // Ignore storage errors
    }
    resetSocial();
    setThemePreference('system');
    setReduceMotion(false);
    setDensity('comfortable');
    setCleared(true);
  };

  if (mode === 'preferences') {
    return (
      <section className="mochi-card-soft flex flex-col gap-6 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[color:var(--mochi-text)]">{p.appearance}</h2>
          {onOpenThemeStore && (
            <button type="button" onClick={onOpenThemeStore} className="mochi-chip hover:brightness-110 transition-mochi-ui">
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{p.themeOpenStore}</span>
            </button>
          )}
        </div>

        {/* Display Mode (Dark, Light, System OS sync) */}
        <div className="space-y-2">
          <span className="mochi-meta block">{p.theme}</span>
          <div className="grid grid-cols-3 sm:inline-grid gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setThemePreference('dark')}
              data-active={preference === 'dark'}
              aria-pressed={preference === 'dark'}
              className="mochi-tab justify-center sm:px-5 py-2.5"
            >
              <Moon className="w-4 h-4" />
              <span>{p.themeDark}</span>
            </button>
            <button
              type="button"
              onClick={() => setThemePreference('light')}
              data-active={preference === 'light'}
              aria-pressed={preference === 'light'}
              className="mochi-tab justify-center sm:px-5 py-2.5"
            >
              <Sun className="w-4 h-4" />
              <span>{p.themeLight}</span>
            </button>
            <button
              type="button"
              onClick={() => setThemePreference('system')}
              data-active={preference === 'system'}
              aria-pressed={preference === 'system'}
              title={`${p.themeSystem} (${theme === 'light' ? p.themeLight : p.themeDark})`}
              className="mochi-tab justify-center sm:px-5 py-2.5"
            >
              <Monitor className="w-4 h-4" />
              <span>{p.themeSystem}</span>
            </button>
          </div>
        </div>

        {/* Owned Theme Collection Visual Cards */}
        <div className="space-y-2.5">
          <span className="mochi-meta block">{p.themeMyCollection}</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {THEME_PRESETS.filter((preset) => ownedPresetIds.includes(preset.id)).map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  aria-pressed={active}
                  className={`flex flex-col gap-2.5 p-3 rounded-2xl border text-start transition-mochi-ui ${
                    active
                      ? 'border-[color:var(--mochi-blue)] bg-[var(--mochi-glow-cyan)] shadow-md'
                      : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] hover:border-[color:var(--mochi-border-light)]'
                  }`}
                >
                  <div
                    className="w-full h-11 rounded-xl border border-black/15 dark:border-white/15 p-2 flex items-center justify-between"
                    style={{ backgroundColor: preset.palette.bg }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="mochi-theme-swatch w-5 h-2 rounded-full" style={{ backgroundColor: preset.palette.accent }} />
                      <span className="w-8 h-2 rounded-full opacity-45" style={{ backgroundColor: preset.palette.text }} />
                    </div>
                    <span
                      className="mochi-theme-swatch w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/30"
                      style={{ backgroundColor: preset.palette.accent }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-xs font-bold text-[color:var(--mochi-text)] truncate">{preset.name}</span>
                    {active && <Check className="w-4 h-4 text-[color:var(--mochi-blue)] shrink-0" aria-hidden="true" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mochi-divider" />

        {/* Language */}
        <div className="space-y-2.5">
          <span className="mochi-meta block">{p.languageLabel}</span>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_LANGUAGES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code as Language)}
                data-active={lang === item.code}
                className="mochi-tab"
              >
                <span className="text-[10px] font-black tracking-widest opacity-80">{item.shortCode}</span>
                <span>{item.label}</span>
                {lang === item.code && <Check className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
        </div>

        <div className="mochi-divider" />

        {/* Motion & Page Density */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="mochi-row justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-xs font-bold text-[color:var(--mochi-text)]">{p.reduceMotion}</span>
              <span className="text-xs text-[color:var(--mochi-text-sub)] block mt-0.5">{p.reduceMotionHint}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reduceMotion}
              aria-label={p.reduceMotion}
              onClick={() => setReduceMotion(!reduceMotion)}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 border ${
                reduceMotion
                  ? 'bg-[color:var(--mochi-blue)] border-transparent'
                  : 'bg-[var(--mochi-surface)] border-[color:var(--mochi-border-light)]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full shadow transition-studio-transform duration-fast ${
                  reduceMotion
                    ? 'translate-x-6 bg-white'
                    : 'translate-x-1 bg-[color:var(--mochi-text-sub)]'
                }`}
              />
            </button>
          </div>

          <div className="mochi-row justify-between gap-3">
            <span className="text-xs font-bold text-[color:var(--mochi-text)]">{p.density}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDensity('comfortable')}
                data-active={density === 'comfortable'}
                className="mochi-tab py-1.5"
              >
                {p.densityComfortable}
              </button>
              <button
                type="button"
                onClick={() => setDensity('compact')}
                data-active={density === 'compact'}
                className="mochi-tab py-1.5"
              >
                {p.densityCompact}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="mochi-card-soft flex flex-col gap-3 p-5">
        <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">{p.localData}</h2>
        <p className="mochi-page-sub">{p.systemClearHint}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={clearLocalData}
            className="mochi-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold"
          >
            <Trash2 className="w-4 h-4" />
            <span>{p.clearLocalData}</span>
          </button>
          {cleared && (
            <span role="status" className="mochi-chip">
              <Check className="w-3.5 h-3.5" /> {p.localDataCleared}
            </span>
          )}
        </div>
      </section>

      <section className="mochi-card-soft flex items-start gap-3 p-5">
        <span className="mochi-icon-badge"><Info className="w-4 h-4" /></span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">{p.aboutSection}</h2>
            <span className="mochi-chip font-mono text-[11px]">{formatVersionBadge(getActiveAppVersion())}</span>
          </div>
          <p className="mochi-page-sub">{p.aboutBody}</p>
        </div>
      </section>
    </div>
  );
};

export default SettingsAppearanceSection;
