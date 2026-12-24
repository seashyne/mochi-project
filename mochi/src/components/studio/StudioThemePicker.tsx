// Visual Studio Theme & Accent picker shared by Studio Hub Account & Settings
// and the Studio Editor Customizer. Displays 6 curated mini-IDE surface cards,
// 7 live accent swatches, and optional UI density/corner/font comfort controls.

import React from 'react';
import { Check, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { useThemeStore } from '../../store/useThemeStore';
import {
  STUDIO_ACCENT_OPTIONS,
  STUDIO_SURFACE_THEMES,
  useStudioUiTokens,
  type StudioDensity,
  type StudioFontSize,
  type StudioRadiusScale,
  type StudioSurfaceTheme
} from '../../store/useStudioUiTokens';

export interface StudioThemePickerProps {
  /** Include compact UI Density, Corner Radius, and Font Scale segmented rows. */
  showControls?: boolean;
  /** Compact layout for dialogs. */
  compact?: boolean;
  /** Optional override label for the Accent row. */
  accentLabel?: string;
}

const DENSITY_OPTIONS: { id: StudioDensity; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'default', label: 'Standard' },
  { id: 'comfortable', label: 'Comfortable' }
];

const RADIUS_OPTIONS: { id: StudioRadiusScale; label: string }[] = [
  { id: 'sharp', label: 'Sharp' },
  { id: 'default', label: 'Standard' },
  { id: 'round', label: 'Rounded' }
];

const FONT_OPTIONS: { id: StudioFontSize; label: string }[] = [
  { id: 'sm', label: '92%' },
  { id: 'md', label: '100%' },
  { id: 'lg', label: '112%' },
  { id: 'xl', label: '122%' }
];

function segBtnClass(active: boolean): string {
  return `flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-studio-transform duration-fast ease-studio-out ${
    active
      ? 'bg-studio-accent text-studio-on-accent border-studio-accent'
      : 'bg-studio-bg text-studio-muted border-studio-border hover:text-studio-text hover:bg-studio-card'
  }`;
}

export const StudioThemePicker: React.FC<StudioThemePickerProps> = ({
  showControls = false,
  compact = false,
  accentLabel = 'Accent Color'
}) => {
  const theme = useThemeStore((s) => s.theme);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);

  const surface = useStudioUiTokens((s) => s.surface);
  const accent = useStudioUiTokens((s) => s.accent);
  const density = useStudioUiTokens((s) => s.density);
  const radius = useStudioUiTokens((s) => s.radius);
  const fontSize = useStudioUiTokens((s) => s.fontSize);
  const updateTokens = useStudioUiTokens((s) => s.updateTokens);
  const resetTokens = useStudioUiTokens((s) => s.resetTokens);

  const effectiveSurface = surface === 'default' ? (theme === 'light' ? 'daylight' : 'obsidian') : surface;

  const handleSelectTheme = (preset: StudioSurfaceTheme) => {
    updateTokens({ surface: preset.id });
    setThemePreference(preset.scheme);
  };

  const handleReset = () => {
    resetTokens();
    setThemePreference('dark');
  };

  return (
    <div data-testid="studio-theme-picker" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-studio-accent" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-wider text-studio-muted">
            Studio Themes
          </span>
        </div>
        <button
          type="button"
          data-testid="studio-theme-reset-btn"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-card border border-studio-border text-[11px] font-semibold text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* 6 Visual Mini-IDE Surface Preview Cards */}
      <div className={`studio-theme-grid grid gap-2.5 ${compact ? "studio-theme-compact" : ""}`}>
        {STUDIO_SURFACE_THEMES.map((item) => {
          const active = effectiveSurface === item.id;
          const p = item.preview;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`studio-surface-card-${item.id}`}
              aria-pressed={active}
              onClick={() => handleSelectTheme(item)}
              className={`group relative text-start rounded-[var(--studio-radius-panel)] p-2 border transition-studio-transform duration-fast ease-studio-out ${
                active
                  ? 'border-studio-accent bg-studio-accent/[0.12] ring-1 ring-studio-accent/45'
                  : 'border-studio-border bg-studio-bg/80 hover:border-studio-accent/60 hover:bg-studio-card/70'
              }`}
            >
              {/* Miniature Studio IDE Preview */}
              <div
                className="h-16 rounded-lg border overflow-hidden flex flex-col mb-2"
                style={{ backgroundColor: p.bg, borderColor: p.border }}
                aria-hidden="true"
              >
                <div
                  className="h-3 px-1.5 flex items-center justify-between border-b"
                  style={{ backgroundColor: p.sidebar, borderColor: p.border }}
                >
                  <div className="flex items-center gap-0.5">
                    <span className="w-1 h-1 rounded-full" style={{ backgroundColor: p.border }} />
                    <span className="w-1 h-1 rounded-full" style={{ backgroundColor: p.border }} />
                    <span className="w-1 h-1 rounded-full" style={{ backgroundColor: p.accent }} />
                  </div>
                  <span className="w-5 h-1 rounded-full" style={{ backgroundColor: p.accent }} />
                </div>
                <div className="flex-1 flex min-h-0">
                  <div
                    className="w-6 p-1 flex flex-col gap-1 border-e"
                    style={{ backgroundColor: p.sidebar, borderColor: p.border }}
                  >
                    <span className="h-1.5 w-full rounded-sm" style={{ backgroundColor: p.accent }} />
                    <span className="h-1 w-3/4 rounded-sm opacity-55" style={{ backgroundColor: p.text }} />
                    <span className="h-1 w-2/3 rounded-sm opacity-40" style={{ backgroundColor: p.text }} />
                  </div>
                  <div className="flex-1 p-1.5 flex flex-col gap-1">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <div
                        className="col-span-2 rounded border flex items-end p-1"
                        style={{ backgroundColor: p.panel, borderColor: p.border }}
                      >
                        <span className="w-4 h-1.5 rounded-sm" style={{ backgroundColor: p.accent }} />
                      </div>
                      <div
                        className="rounded border p-1 flex flex-col gap-0.5"
                        style={{ backgroundColor: p.panel, borderColor: p.border }}
                      >
                        <span className="h-1 w-full rounded-sm opacity-60" style={{ backgroundColor: p.text }} />
                        <span className="h-1 w-2/3 rounded-sm opacity-35" style={{ backgroundColor: p.text }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-studio-text truncate">{item.name}</span>
                <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-studio-muted">
                  {item.scheme === 'dark' ? (
                    <Moon className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    <Sun className="w-2.5 h-2.5 text-studio-warning" aria-hidden="true" />
                  )}
                </span>
              </div>
              <p className="text-[10px] text-studio-muted truncate mt-0.5">{item.tagline}</p>

              {active && (
                <span
                  className="absolute top-3 end-3 w-4 h-4 rounded-full bg-studio-accent text-studio-on-accent flex items-center justify-center shadow-sm"
                  aria-hidden="true"
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Crisp Accent Swatch Pills */}
      <div className="pt-3 border-t border-studio-border/60 space-y-2">
        <span className="block text-xs font-semibold text-studio-muted">{accentLabel}</span>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {STUDIO_ACCENT_OPTIONS.map((opt) => {
            const active = accent === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`studio-accent-btn-${opt.id}`}
                aria-pressed={active}
                onClick={() => updateTokens({ accent: opt.id })}
                className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl border text-[11px] transition-studio-transform duration-fast ease-studio-out ${
                  active
                    ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-bold'
                    : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text hover:bg-studio-card'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full border border-studio-border/80 flex items-center justify-center"
                  style={{ backgroundColor: `rgb(${opt.swatchRgb})` }}
                  aria-hidden="true"
                >
                  {active && <Check className="w-2.5 h-2.5 text-studio-on-accent stroke-[3]" />}
                </span>
                <span className="truncate max-w-full">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {showControls && (
        <div className="pt-3 border-t border-studio-border/60 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-studio-muted">Density</span>
            <div className="flex items-center gap-1">
              {DENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={density === opt.id}
                  onClick={() => updateTokens({ density: opt.id })}
                  className={segBtnClass(density === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-studio-muted">Corners</span>
            <div className="flex items-center gap-1">
              {RADIUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={radius === opt.id}
                  onClick={() => updateTokens({ radius: opt.id })}
                  className={segBtnClass(radius === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-studio-muted">Text Size</span>
            <div className="flex items-center gap-1">
              {FONT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={fontSize === opt.id}
                  onClick={() => updateTokens({ fontSize: opt.id })}
                  className={`${segBtnClass(fontSize === opt.id)} tabular-nums`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
