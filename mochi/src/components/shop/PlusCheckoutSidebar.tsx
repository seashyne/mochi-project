// Sticky right-column subscription checkout card matching TopupCheckoutSidebar.

import React from 'react';
import { ArrowRight, CheckCircle2, Crown, Info, Lock, Palette, ShieldCheck } from 'lucide-react';
import type { TopupOrder } from '../../api/payments';
import type { WalletTranslations } from '../../i18n/walletTypes';

export interface PlusCheckoutSidebarProps {
  isPlusMember: boolean;
  provider: 'promptpay' | 'stripe' | 'sandbox';
  methodLabel: string;
  priceThbSatang: number;
  priceUsdCents: number;
  monthlyCoinsGrant: number;
  liveGatewayReady: boolean;
  busy: boolean;
  activeOrder: TopupOrder | null;
  notice: { kind: 'ok' | 'info' | 'err'; text: string } | null;
  labels: WalletTranslations;
  onSubscribe: () => void;
  onSandboxSettle: () => void;
  onCancel: () => void;
  onOpenThemes?: () => void;
}

export const PlusCheckoutSidebar: React.FC<PlusCheckoutSidebarProps> = ({
  isPlusMember,
  provider,
  methodLabel,
  priceThbSatang,
  priceUsdCents,
  monthlyCoinsGrant,
  liveGatewayReady,
  busy,
  activeOrder,
  notice,
  labels,
  onSubscribe,
  onSandboxSettle,
  onCancel,
  onOpenThemes
}) => {
  const isThb = provider === 'promptpay';
  const priceLabel = isThb
    ? `${(priceThbSatang / 100).toLocaleString()} THB`
    : `$${(priceUsdCents / 100).toFixed(2)}`;

  return (
    <aside className="rounded-3xl bg-[var(--mochi-card)] border border-amber-500/35 shadow-xl overflow-hidden lg:sticky lg:top-20">
      <div className="px-5 py-4 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/70 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[color:var(--mochi-text)]">
          <Crown className="w-4 h-4 text-amber-400" />
          <span>Mochi Plus</span>
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
            isPlusMember
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
          }`}
        >
          {isPlusMember ? labels.plusActiveBadge : labels.plusInactiveBadge}
        </span>
      </div>

      <div className="p-5 space-y-5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl font-black text-[color:var(--mochi-text)] tabular-nums">{priceLabel}</span>
          <span className="text-xs font-bold text-[color:var(--mochi-text-muted)]">{labels.plusPerMonth}</span>
        </div>

        <dl className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
            <dt>{labels.plusMonthlyCoinsLabel}</dt>
            <dd className="font-mono font-bold text-amber-400">{`+${monthlyCoinsGrant.toLocaleString()} MC`}</dd>
          </div>
          <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
            <dt>{labels.plusPerkThemesTitle}</dt>
            <dd className="font-bold text-emerald-400">{labels.plusFreeValue}</dd>
          </div>
          <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
            <dt>{labels.plusBillingCycleLabel}</dt>
            <dd className="font-bold text-[color:var(--mochi-text)]">{labels.plusMonthlyLabel}</dd>
          </div>
          <div className="flex items-center justify-between text-[color:var(--mochi-text-sub)]">
            <dt>{labels.paymentMethodTitle}</dt>
            <dd className="font-bold text-[color:var(--mochi-text)]">{methodLabel}</dd>
          </div>
        </dl>

        {isPlusMember ? (
          <div className="space-y-2.5">
            {onOpenThemes && (
              <button
                type="button"
                onClick={onOpenThemes}
                className="mochi-btn-primary w-full py-3 px-4 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2"
              >
                <Palette className="w-4 h-4" />
                <span>{labels.plusAllThemesCta}</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="mochi-btn-secondary w-full py-2.5 px-4 rounded-2xl text-xs font-bold disabled:opacity-50"
            >
              {labels.plusCancelBtn}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onSubscribe}
            className="mochi-btn-primary w-full py-3 px-5 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Crown className="w-4 h-4" />
            <span>{busy ? labels.creatingOrder : labels.plusSubscribeBtn}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        {!isPlusMember && !liveGatewayReady && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[11px] leading-relaxed text-[color:var(--mochi-text-sub)]">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{labels.gatewaySetupNotice}</span>
          </div>
        )}

        {activeOrder && !isPlusMember && (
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
