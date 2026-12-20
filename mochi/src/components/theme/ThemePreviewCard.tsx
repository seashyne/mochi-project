// Interactive Theme Store card with a live miniature Mochi UI preview, swatches, and buy/preview/apply actions.

import React from 'react';
import { Check, Coins, Eye, EyeOff, Moon, Sparkles, Sun, Lock } from 'lucide-react';
import { ThemePreset, ThemeRarity } from '../../theme/themeCatalog';
import { useI18n } from '../../i18n/context';

export interface ThemePreviewCardProps {
  preset: ThemePreset;
  price: number;
  isOwned: boolean;
  isActive: boolean;
  isPreviewing: boolean;
  onApply: (preset: ThemePreset) => void;
  onTogglePreview: (preset: ThemePreset) => void;
  onBuy: (preset: ThemePreset) => void;
}

const RARITY_STYLES: Record<ThemeRarity, { label: string; className: string }> = {
  starter: {
    label: 'STARTER',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
  },
  rare: {
    label: 'RARE',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35'
  },
  epic: {
    label: 'EPIC',
    className: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/35'
  },
  legendary: {
    label: 'LEGENDARY',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
  }
};

export const ThemePreviewCard: React.FC<ThemePreviewCardProps> = ({
  preset,
  price,
  isOwned,
  isActive,
  isPreviewing,
  onApply,
  onTogglePreview,
  onBuy
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const { palette } = preset;
  const rarity = RARITY_STYLES[preset.rarity];

  return (
    <article
      className={`mochi-card-soft flex flex-col justify-between gap-4 p-4 transition-mochi-ui ${
        isActive
          ? 'ring-2 ring-[var(--mochi-blue)]'
          : isPreviewing
            ? 'ring-2 ring-amber-400'
            : ''
      }`}
    >
      <div className="space-y-3.5">
        {/* Miniature Live Mochi UI Mockup rendered in the theme's exact colors */}
        <div
          style={{
            backgroundColor: palette.bg,
            borderColor: palette.border
          }}
          className="relative aspect-[16/10] w-full rounded-xl border overflow-hidden p-2.5 flex flex-col gap-2 select-none"
        >
          {/* Ambient theme glow */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle at 22% 18%, ${palette.accent}33, transparent 58%), radial-gradient(circle at 82% 28%, ${palette.accentSecondary}2e, transparent 55%)`
            }}
            className="absolute inset-0 pointer-events-none"
          />

          {/* Mini Topbar */}
          <div
            style={{ backgroundColor: palette.sidebar, borderColor: palette.border }}
            className="relative z-10 h-5 rounded-md border px-2 flex items-center justify-between"
          >
            <div className="flex items-center gap-1.5">
              <span
                style={{ backgroundColor: palette.accent }}
                className="mochi-theme-swatch w-2.5 h-2.5 rounded-sm"
              />
              <span style={{ backgroundColor: palette.text }} className="w-8 h-1.5 rounded-full opacity-80" />
            </div>
            <div className="flex items-center gap-1">
              <span style={{ backgroundColor: palette.textSub }} className="w-5 h-1.5 rounded-full opacity-45" />
              <span
                style={{ backgroundColor: palette.accentSecondary }}
                className="mochi-theme-swatch w-2.5 h-2.5 rounded-full"
              />
            </div>
          </div>

          {/* Mini Sidebar + Content Area */}
          <div className="relative z-10 flex-1 flex gap-2 min-h-0">
            <div
              style={{ backgroundColor: palette.sidebar, borderColor: palette.border }}
              className="w-11 rounded-md border p-1.5 flex flex-col gap-1.5"
            >
              <span
                style={{ backgroundColor: palette.accent }}
                className="mochi-theme-swatch h-2 w-full rounded-sm opacity-90"
              />
              <span style={{ backgroundColor: palette.textSub }} className="h-1.5 w-3/4 rounded-full opacity-40" />
              <span style={{ backgroundColor: palette.textSub }} className="h-1.5 w-5/6 rounded-full opacity-35" />
              <span style={{ backgroundColor: palette.textSub }} className="h-1.5 w-2/3 rounded-full opacity-30" />
            </div>

            <div className="flex-1 flex flex-col gap-1.5 min-w-0">
              {/* Mini Spotlight Hero */}
              <div
                style={{ backgroundColor: palette.card, borderColor: palette.border }}
                className="flex-1 rounded-md border p-2 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <span style={{ backgroundColor: palette.text }} className="block h-2 w-2/3 rounded-full opacity-85" />
                  <span style={{ backgroundColor: palette.textSub }} className="block h-1.5 w-1/2 rounded-full opacity-50" />
                </div>
                <span
                  style={{
                    background: `linear-gradient(135deg, ${palette.accent}, ${palette.accentSecondary})`
                  }}
                  className="mochi-theme-swatch inline-block h-3 w-12 rounded-md"
                />
              </div>
              {/* Mini Game Row */}
              <div className="grid grid-cols-2 gap-1.5 h-7">
                <div
                  style={{ backgroundColor: palette.card, borderColor: palette.border }}
                  className="rounded-md border"
                />
                <div
                  style={{ backgroundColor: palette.card, borderColor: palette.border }}
                  className="rounded-md border"
                />
              </div>
            </div>
          </div>

          {/* Top-right status pill */}
          <div className="absolute top-2 end-2 z-20 flex items-center gap-1">
            {isActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-bold shadow">
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>{p.themeActive}</span>
              </span>
            )}
            {isPreviewing && !isActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/95 text-slate-950 text-[10px] font-bold shadow">
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>{p.themePreviewing}</span>
              </span>
            )}
          </div>
        </div>

        {/* Metadata, Rarity, Scheme & Swatches */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[color:var(--mochi-text)] truncate">
                {preset.name}
              </h3>
              <p className="text-[11px] font-medium text-[color:var(--mochi-text-muted)] truncate">
                {preset.tagline}
              </p>
            </div>
            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold shrink-0 ${rarity.className}`}>
              {rarity.label}
            </span>
          </div>

          <p className="text-xs text-[color:var(--mochi-text-sub)] line-clamp-2 min-h-[2rem]">
            {preset.description}
          </p>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            {/* Color Swatches (forced-color-adjust: none via .mochi-theme-swatch) */}
            <div className="flex items-center gap-1.5" aria-label="Color palette">
              {[palette.bg, palette.card, palette.accent, palette.accentSecondary].map((hex, idx) => (
                <span
                  key={`${preset.id}-${idx}`}
                  style={{ backgroundColor: hex }}
                  className="mochi-theme-swatch w-4 h-4 rounded-full border border-black/20 dark:border-white/25 shadow-sm"
                />
              ))}
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--mochi-text-muted)]">
              {preset.scheme === 'dark' ? (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{preset.scheme === 'dark' ? p.themeDark : p.themeLight}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Price & Actions Footer */}
      <div className="pt-3 border-t border-[color:var(--mochi-border)] space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          {isOwned ? (
            <span className="inline-flex items-center gap-1 font-bold text-emerald-500 dark:text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{price === 0 ? p.themeFree : p.themeOwned}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono font-extrabold text-amber-500 dark:text-amber-400">
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{price === 0 ? p.themeFree : `${price} MC`}</span>
            </span>
          )}
        </div>

        {isOwned ? (
          <button
            type="button"
            disabled={isActive}
            onClick={() => onApply(preset)}
            className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-mochi-ui ${
              isActive
                ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 dark:text-emerald-300 cursor-default'
                : 'mochi-btn-primary'
            }`}
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isActive ? p.themeActive : p.themeApply}</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onTogglePreview(preset)}
              className="mochi-btn-secondary inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold"
            >
              {isPreviewing ? (
                <EyeOff className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-[color:var(--mochi-blue)]" aria-hidden="true" />
              )}
              <span>{isPreviewing ? p.themeExitPreview : p.themePreview}</span>
            </button>

            <button
              type="button"
              onClick={() => onBuy(preset)}
              className="mochi-btn-primary inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{p.themeBuy}</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
};

export default ThemePreviewCard;
