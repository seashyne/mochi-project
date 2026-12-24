// Bottom promo & creator economics cards for the dedicated Coin Top-Up page.

import React from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import type { WalletTranslations } from '../../i18n/walletTypes';
import type { CommerceSection } from './CommerceTabsBar';

export interface TopupInfoCardsProps {
  labels: WalletTranslations;
  onOpenPlus?: () => void;
  onNavigateTab?: (tab: CommerceSection) => void;
}

export const TopupInfoCards: React.FC<TopupInfoCardsProps> = ({
  labels,
  onOpenPlus,
  onNavigateTab
}) => {
  const handlePlus = () => {
    if (onOpenPlus) onOpenPlus();
    else onNavigateTab?.('plus');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <button
        type="button"
        onClick={handlePlus}
        className="mochi-pressable rounded-3xl p-5 bg-[var(--mochi-card)] border border-amber-500/30 hover:border-amber-400/60 flex items-center justify-between gap-4 text-start"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-400">
            <Crown className="w-4 h-4" aria-hidden="true" />
            <span>{labels.plusBannerTitle}</span>
          </div>
          <p className="text-xs text-[color:var(--mochi-text-sub)] leading-relaxed">{labels.plusBannerSub}</p>
        </div>
        <span className="mochi-btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold shrink-0">
          {labels.plusBannerCta}
        </span>
      </button>

      <section className="rounded-3xl p-5 bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-400">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          <span>{labels.creatorEconomyTitle}</span>
        </div>
        <ul className="space-y-1 text-xs text-[color:var(--mochi-text-sub)]">
          <li>{labels.creatorEconomyGames}</li>
          <li>{labels.creatorEconomyUgc}</li>
          <li>{labels.creatorEconomyDevEx}</li>
        </ul>
      </section>
    </div>
  );
};
