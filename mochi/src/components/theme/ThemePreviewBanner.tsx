// Floating bottom banner shown across the portal while the user live-previews an unowned Theme Pack.

import React from 'react';
import { Coins, Eye, Palette, X } from 'lucide-react';
import { useThemeStore } from '../../store/useThemeStore';
import { getThemePreset, ThemePresetId } from '../../theme/themeCatalog';
import { useI18n } from '../../i18n/context';

export interface ThemePreviewBannerProps {
  previewPresetId?: ThemePresetId | null;
  onOpenThemeStore?: () => void;
}

export const ThemePreviewBanner: React.FC<ThemePreviewBannerProps> = ({
  previewPresetId: previewOverride,
  onOpenThemeStore
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const storePreviewId = useThemeStore((s) => s.previewPresetId);
  const stopPreview = useThemeStore((s) => s.stopPreview);
  const previewPresetId = previewOverride !== undefined ? previewOverride : storePreviewId;

  if (!previewPresetId) return null;

  const preset = getThemePreset(previewPresetId);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-0 z-40 px-4 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto mochi-glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-2xl w-full shadow-2xl border border-[color:var(--mochi-border-light)]">
        <div className="flex items-center gap-3 min-w-0">
          <span
            style={{
              backgroundColor: preset.palette.accent,
              color: preset.id === 'theme_royal_gold' ? '#181205' : '#ffffff'
            }}
            className="mochi-theme-swatch w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[color:var(--mochi-text)] truncate">
                {preset.name}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-bold">
                <Coins className="w-3 h-3" aria-hidden="true" />
                <span>{preset.price} MC</span>
              </span>
            </div>
            <p className="text-[11px] text-[color:var(--mochi-text-sub)] truncate">
              {p.themePreviewBannerHint}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenThemeStore && (
            <button
              type="button"
              onClick={onOpenThemeStore}
              className="mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
            >
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{p.themeStoreNav}</span>
            </button>
          )}
          <button
            type="button"
            onClick={stopPreview}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{p.themeExitPreview}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ThemePreviewBanner;
