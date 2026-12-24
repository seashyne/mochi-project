// Sticky right-column checkout summary sidebar for the full-page Coin Top-Up storefront.

import React from 'react';
import { ArrowRight, CheckCircle2, Info, Lock, ShieldCheck } from 'lucide-react';
import type { CoinPack, TopupOrder } from '../../api/payments';
import type { WalletTranslations } from '../../i18n/walletTypes';
import { CoinIcon } from '../common/CoinIcon';

export interface TopupCheckoutSidebarProps {
  selectedPack: CoinPack | null;
  provider: 'promptpay' | 'stripe' | 'sandbox';
  methodLabel: string;
  liveGatewayReady: boolean;
  busy: boolean;
  activeOrder: TopupOrder | null;
  notice: { kind: 'ok' | 'info' | 'err'; text: string } | null;
  labels: WalletTranslations;
  onCheckout: () => void;
  onSandboxSettle: () => void;
}

export const TopupCheckoutSidebar: React.FC<TopupCheckoutSidebarProps> = ({
  selectedPack,
  provider,
  methodLabel,
  liveGatewayReady,
  busy,
  activeOrder,
  notice,
  labels,
  onCheckout,
  onSandboxSettle
}) => {
  const isThb = provider === 'promptpay';
  const totalCoins = selectedPack ? selectedPack.coins + selectedPack.bonusCoins : 0;
  const priceLabel = selectedPack
    ? isThb
      ? `${(selectedPack.thbSatang / 100).toLocaleString()} THB`
      : `$${(selectedPack.usdCents / 100).toFixed(2)}`
    : '-';

  return (
    <aside className="rounded-3xl bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] shadow-xl overflow-hidden lg:sticky lg:top-20">
      <div className="px-5 py-4 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/60">
        <h2 className="text-sm font-extrabold text-[color:var(--mochi-text)]">{labels.orderSummaryTitle}</h2>
      </div>

      <div className="p-5 space-y-5">
        {selectedPack ? (
          <>
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[var(--mochi-surface)] border border-amber-500/25">
              <div className="w-14 h-14 rounded-2xl bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] flex items-center justify-center shrink-0">
                <CoinIcon className="w-10 h-10" />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-[color:var(--mochi-text)] tabular-nums">
                    {totalCoins.toLocaleString()}
                  </span>
                  <span className="text-xs font-extrabold text-amber-400">MC</span>
                </div>
                <p className="text-[11px] text-[color:var(--mochi-text-muted)] truncate">{selectedPack.label}</p>
              </div>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
                <dt>{labels.baseCoinsLabel}</dt>
                <dd className="font-mono font-bold text-[color:var(--mochi-text)] tabular-nums">
                  {`${selectedPack.coins.toLocaleString()} MC`}
                </dd>
              </div>
              <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
                <dt>{labels.bonusChip}</dt>
                <dd className="font-mono font-bold text-emerald-400 tabular-nums">
                  {`+${selectedPack.bonusCoins.toLocaleString()} MC`}
                </dd>
              </div>
              <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
                <dt>{labels.paymentMethodTitle}</dt>
                <dd className="font-bold text-[color:var(--mochi-text)]">{methodLabel}</dd>
              </div>
              <div className="pt-3 border-t border-[color:var(--mochi-border)] flex items-baseline justify-between">
                <dt className="font-bold text-[color:var(--mochi-text)]">{labels.totalCoinsLabel}</dt>
                <dd className="text-xl font-black text-[color:var(--mochi-text)] tabular-nums">{priceLabel}</dd>
              </div>
            </dl>

            <button
              type="button"
              disabled={busy}
              onClick={onCheckout}
              className="mochi-btn-primary w-full py-3 px-5 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{busy ? labels.creatingOrder : labels.buyNowBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : (
          <p className="text-xs text-[color:var(--mochi-text-muted)] text-center py-6">{labels.noPacksAvailable}</p>
        )}

        {!liveGatewayReady && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[11px] leading-relaxed text-[color:var(--mochi-text-sub)]">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{labels.gatewaySetupNotice}</span>
          </div>
        )}

        {activeOrder && (
          <div className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--mochi-surface)] border border-emerald-500/30">
            <div className="flex items-start gap-2 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-[color:var(--mochi-text)] truncate">
                  {`${labels.orderCreatedTitle}: ${activeOrder.id}`}
                </p>
                <p className="text-[11px] text-[color:var(--mochi-text-muted)] mt-0.5">{labels.orderPendingHint}</p>
              </div>
            </div>
            {activeOrder.provider === 'sandbox' && activeOrder.status === 'pending' && (
              <button
                type="button"
                disabled={busy}
                onClick={onSandboxSettle}
                className="mochi-btn-primary w-full py-2 rounded-xl text-xs font-extrabold"
              >
                {labels.sandboxSettleBtn}
              </button>
            )}
          </div>
        )}

        {notice && (
          <p
            className={`text-xs font-semibold ${
              notice.kind === 'err' ? 'text-rose-400' : notice.kind === 'ok' ? 'text-emerald-400' : 'text-[color:var(--mochi-text-sub)]'
            }`}
          >
            {notice.text}
          </p>
        )}

        <div className="flex items-center justify-center gap-1.5 pt-2 border-t border-[color:var(--mochi-border)] text-[11px] text-[color:var(--mochi-text-muted)]">
          <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">{labels.secureCheckoutNote}</span>
        </div>
      </div>
    </aside>
  );
};
