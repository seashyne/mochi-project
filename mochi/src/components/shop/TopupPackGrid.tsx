// Full-width storefront coin pack rows with tiered visuals, bonus chips, and clear price pills.

import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import type { CoinPack } from '../../api/payments';
import type { WalletTranslations } from '../../i18n/walletTypes';
import { CoinIcon } from '../common/CoinIcon';

export interface TopupPackGridProps {
  packs: CoinPack[];
  selectedId: string | null;
  provider: 'promptpay' | 'stripe' | 'sandbox';
  onSelect: (packId: string) => void;
  labels: WalletTranslations;
}

export const TopupPackGrid: React.FC<TopupPackGridProps> = ({
  packs,
  selectedId,
  provider,
  onSelect,
  labels
}) => {
  if (packs.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[color:var(--mochi-border)] bg-[var(--mochi-card)] text-center py-12 text-xs text-[color:var(--mochi-text-muted)]">
        {labels.noPacksAvailable}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {packs.map((pack, idx) => {
        const isSelected = selectedId === pack.id;
        const totalCoins = pack.coins + pack.bonusCoins;
        const isThb = provider === 'promptpay';
        const priceLabel = isThb
          ? `${(pack.thbSatang / 100).toLocaleString()} THB`
          : `$${(pack.usdCents / 100).toFixed(2)}`;
        const unitLabel = isThb
          ? `${((pack.thbSatang / 100) / totalCoins).toFixed(3)} THB`
          : `$${((pack.usdCents / 100) / totalCoins).toFixed(4)}`;
        const badge =
          pack.id === 'pack_5500'
            ? labels.bestValueBadge
            : pack.id === 'pack_2200'
              ? labels.popularBadge
              : null;
        const iconSize = idx === 0 ? 'w-9 h-9' : idx === 1 ? 'w-10 h-10' : idx === 2 ? 'w-11 h-11' : 'w-12 h-12';
        const isBest = pack.id === 'pack_5500';

        return (
          <button
            key={pack.id}
            type="button"
            onClick={() => onSelect(pack.id)}
            aria-pressed={isSelected}
            className={`group relative w-full flex items-center justify-between gap-4 px-5 py-4 rounded-3xl border text-start transition-mochi-ui ${
              isSelected
                ? 'bg-[var(--mochi-card)] border-[color:var(--mochi-blue)] ring-2 ring-[color:var(--mochi-blue)]/25 shadow-lg'
                : isBest
                  ? 'bg-[var(--mochi-card)] border-amber-500/40 hover:border-amber-400/70'
                  : 'bg-[var(--mochi-card)] border-[color:var(--mochi-border)] hover:border-amber-500/45'
            }`}
          >
            {badge && (
              <span
                className={`absolute -top-2.5 start-5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-sm ${
                  isBest ? 'bg-amber-400 text-slate-950' : 'bg-[color:var(--mochi-blue)] text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                {badge}
              </span>
            )}

            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex items-center justify-center shrink-0 transition-studio-transform duration-fast group-hover:scale-105">
                <CoinIcon className={iconSize} />
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-black text-[color:var(--mochi-text)] tabular-nums leading-none">
                    {totalCoins.toLocaleString()}
                  </span>
                  <span className="text-xs font-extrabold text-amber-400 uppercase">MC</span>
                  {pack.bonusCoins > 0 && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold">
                      {`+${pack.bonusCoins.toLocaleString()} ${labels.bonusChip}`}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[color:var(--mochi-text-muted)] font-mono">
                  {`${unitLabel} ${labels.perCoin}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span
                className={`min-w-[104px] text-center px-4 py-2 rounded-2xl text-sm font-extrabold tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-[color:var(--mochi-blue)] text-white shadow-sm'
                    : 'bg-[var(--mochi-surface)] text-[color:var(--mochi-text)] border border-[color:var(--mochi-border)] group-hover:border-amber-500/40'
                }`}
              >
                {priceLabel}
              </span>
              <span
                aria-hidden="true"
                className={`w-6 h-6 rounded-full flex items-center justify-center border transition-colors ${
                  isSelected
                    ? 'bg-[color:var(--mochi-blue)] border-[color:var(--mochi-blue)] text-white'
                    : 'border-[color:var(--mochi-border)] bg-transparent'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" />}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
