// Theme showcase & perk cards for the full-page Mochi Plus storefront.

import React from 'react';
import { ArrowRight, Crown, Hammer, Palette, Sparkles } from 'lucide-react';
import { THEME_PRESETS } from '../../theme/themeCatalog';
import type { WalletTranslations } from '../../i18n/walletTypes';
import { CoinIcon } from '../common/CoinIcon';

export interface PlusBenefitsSectionProps {
  labels: WalletTranslations;
  onOpenThemes?: () => void;
}

export const PlusBenefitsSection: React.FC<PlusBenefitsSectionProps> = ({ labels, onOpenThemes }) => {
  const perks = [
    {
      id: 'coins',
      title: labels.plusPerkCoinsTitle,
      sub: labels.plusPerkCoinsSub,
      icon: <CoinIcon className="w-6 h-6" />
    },
    {
      id: 'themes',
      title: labels.plusPerkThemesTitle,
      sub: labels.plusPerkThemesSub,
      icon: <Palette className="w-5 h-5 text-[color:var(--mochi-blue)]" />
    },
    {
      id: 'studio',
      title: labels.plusPerkStudioTitle,
      sub: labels.plusPerkStudioSub,
      icon: <Hammer className="w-5 h-5 text-emerald-400" />
    },
    {
      id: 'badge',
      title: labels.plusPerkBadgeTitle,
      sub: labels.plusPerkBadgeSub,
      icon: <Crown className="w-5 h-5 text-amber-400" />
    }
  ];

  return (
    <div className="space-y-5">
      {/* Live All-Themes-Free Showcase Strip */}
      <section className="rounded-3xl p-5 bg-[var(--mochi-card)] border border-amber-500/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-400 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{labels.plusThemesFreeBadge}</span>
            </span>
            <h2 className="text-base font-black text-[color:var(--mochi-text)]">
              {`${labels.plusAllThemesTitle} (${THEME_PRESETS.length})`}
            </h2>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">{labels.plusAllThemesSub}</p>
          </div>
          {onOpenThemes && (
            <button
              type="button"
              onClick={onOpenThemes}
              className="mochi-btn-secondary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold shrink-0"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{labels.plusAllThemesCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {THEME_PRESETS.slice(0, 8).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={onOpenThemes}
              className="group rounded-2xl p-2.5 bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] hover:border-amber-400/50 transition-colors text-start space-y-2"
            >
              <div
                style={{ backgroundColor: preset.palette.bg, borderColor: preset.palette.border }}
                className="h-10 rounded-xl border p-1.5 flex items-center justify-between"
              >
                <span style={{ backgroundColor: preset.palette.accent }} className="w-4 h-4 rounded-md" />
                <span style={{ backgroundColor: preset.palette.accentSecondary }} className="w-3 h-3 rounded-full" />
              </div>
              <p className="text-[11px] font-bold text-[color:var(--mochi-text)] truncate">{preset.name}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 4 Perk Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {perks.map((perk) => (
          <div
            key={perk.id}
            className="rounded-3xl p-4 bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] flex items-start gap-3.5"
          >
            <div className="w-11 h-11 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex items-center justify-center shrink-0">
              {perk.icon}
            </div>
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm font-extrabold text-[color:var(--mochi-text)]">{perk.title}</h3>
              <p className="text-xs leading-relaxed text-[color:var(--mochi-text-sub)]">{perk.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
