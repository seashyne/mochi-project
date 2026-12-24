// Mochi Plus status/promo banner displayed inside the Theme Store.

import React from 'react';
import { Crown } from 'lucide-react';
import type { WalletTranslations } from '../../i18n/walletTypes';

export interface ThemePlusBannerProps {
  isPlusMember: boolean;
  labels: WalletTranslations;
  onOpenPlus?: () => void;
}

export const ThemePlusBanner: React.FC<ThemePlusBannerProps> = ({ isPlusMember, labels, onOpenPlus }) => {
  if (isPlusMember) {
    return (
      <div role="status" className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 text-amber-300 text-xs font-bold flex items-center gap-2">
        <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{labels.plusThemesBannerText}</span>
      </div>
    );
  }
  if (!onOpenPlus) return null;
  return (
    <button
      type="button"
      onClick={onOpenPlus}
      className="w-full p-3.5 rounded-2xl bg-[var(--mochi-card)] border border-amber-500/30 hover:border-amber-400/60 text-xs font-bold flex items-center justify-between gap-2 text-start transition-colors"
    >
      <span className="inline-flex items-center gap-2 text-amber-400">
        <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{labels.plusThemesPerkHint}</span>
      </span>
      <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-300 text-[11px] shrink-0">
        {labels.plusBannerCta}
      </span>
    </button>
  );
};
