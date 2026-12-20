// Full-page Coin Top-Up storefront (/topup): pack grid, payment method picker,
// sticky checkout summary, and creator-economy info cards.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { paymentsApi, type CoinPack, type TopupOrder } from '../api/payments';
import { CommerceTabsBar, type CommerceSection } from '../components/shop/CommerceTabsBar';
import { TopupPackGrid } from '../components/shop/TopupPackGrid';
import { TopupCheckoutSidebar } from '../components/shop/TopupCheckoutSidebar';
import { TopupInfoCards } from '../components/shop/TopupInfoCards';
import { BetaBillingBanner } from '../components/shop/BetaBillingBanner';
import { CoinIcon } from '../components/common/CoinIcon';

type TopupProvider = 'promptpay' | 'stripe' | 'sandbox';

export interface TopupPageProps {
  onNavigateTab?: (tab: CommerceSection) => void;
  onOpenAuth?: () => void;
}

export const TopupPage: React.FC<TopupPageProps> = ({ onNavigateTab, onOpenAuth }) => {
  const { t } = useI18n();
  const w = t.wallet;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [providers, setProviders] = useState<{ stripe: boolean; promptpay: boolean; sandbox: boolean }>({
    stripe: false, promptpay: false, sandbox: false
  });
  const [provider, setProvider] = useState<TopupProvider>('promptpay');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [orders, setOrders] = useState<TopupOrder[]>([]);
  const [activeOrder, setActiveOrder] = useState<TopupOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    paymentsApi.getPacks().then((res) => {
      if (cancelled) return;
      setPacks(res.packs ?? []);
      setProviders(res.providers ?? { stripe: false, promptpay: false, sandbox: false });
      const first = res.packs?.[0];
      if (first) setSelectedId((cur) => cur ?? first.id);
      if (!res.providers?.promptpay) {
        setProvider(res.providers?.stripe ? 'stripe' : res.providers?.sandbox ? 'sandbox' : 'promptpay');
      }
    }).catch(() => { if (!cancelled) setPacks([]); });
    return () => { cancelled = true; };
  }, []);

  const refreshOrders = useCallback(() => {
    if (!token) { setOrders([]); return; }
    paymentsApi.listOrders(token).then(setOrders).catch(() => setOrders([]));
  }, [token]);

  useEffect(() => { refreshOrders(); }, [refreshOrders]);

  const selectedPack = useMemo(() => packs.find((p) => p.id === selectedId) ?? null, [packs, selectedId]);
  const liveGatewayReady = provider === 'stripe' ? providers.stripe : provider === 'promptpay' ? providers.promptpay : false;
  const methodLabel = provider === 'promptpay' ? w.methodPromptPay : provider === 'stripe' ? w.methodStripe : w.methodSandbox;

  const methods: { id: TopupProvider; label: string; sub: string; enabled: boolean }[] = [
    { id: 'promptpay', label: w.methodPromptPay, sub: w.methodPromptPaySub, enabled: providers.promptpay },
    { id: 'stripe', label: w.methodStripe, sub: w.methodStripeSub, enabled: providers.stripe },
    { id: 'sandbox', label: w.methodSandbox, sub: w.methodSandboxSub, enabled: providers.sandbox }
  ];

  const handleCheckout = async () => {
    if (!user || !token) { onOpenAuth?.(); return; }
    if (!selectedPack || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const order = await paymentsApi.createCheckout(
        { packId: selectedPack.id, provider, currency: provider === 'promptpay' ? 'THB' : 'USD' },
        token
      );
      setActiveOrder(order);
      setNotice({ kind: 'info', text: w.orderPendingHint });
      refreshOrders();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : w.noPacksAvailable });
    } finally {
      setBusy(false);
    }
  };

  const handleSandboxSettle = async () => {
    if (!token || !activeOrder || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await paymentsApi.completeSandboxOrder(activeOrder.id, token);
      if (typeof res.balance === 'number') updateUser({ coins: res.balance });
      setNotice({ kind: 'ok', text: `${w.topupSuccessNotice}: ${res.balance.toLocaleString()} MC` });
      setActiveOrder(null);
      refreshOrders();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : w.noPacksAvailable });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="topup-page" className="max-w-6xl mx-auto w-full px-3 sm:px-5 py-5 space-y-6">
      <CommerceTabsBar active="topup" onNavigateTab={onNavigateTab} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-amber-400 uppercase">
            <CoinIcon className="w-4 h-4" />
            <span>{w.pageEyebrow}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[color:var(--mochi-text)] tracking-tight">{w.pageTitle}</h1>
          <p className="text-sm text-[color:var(--mochi-text-sub)] max-w-xl">{w.pageSubtitle}</p>
        </div>
        {user && (
          <div className="rounded-2xl px-4 py-3 bg-[var(--mochi-card)] border border-[color:var(--mochi-border)]">
            <div className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)]">{w.totalBalance}</div>
            <div className="text-xl font-black text-amber-400 font-mono tabular-nums">
              {(user.coins ?? 0).toLocaleString()} MC
            </div>
          </div>
        )}
      </header>

      {!providers.promptpay && !providers.stripe && !providers.sandbox && (
        <BetaBillingBanner labels={w} />
      )}

      {notice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.kind === 'ok'
              ? 'border-emerald-500/35 text-emerald-400 bg-emerald-500/10'
              : notice.kind === 'err'
                ? 'border-rose-500/35 text-rose-400 bg-rose-500/10'
                : 'border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] bg-[var(--mochi-card)]'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="space-y-5">
          <section className="rounded-3xl p-5 bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] space-y-3">
            <h2 className="text-sm font-extrabold text-[color:var(--mochi-text)]">{w.paymentMethodTitle}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {methods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={!m.enabled}
                  aria-pressed={provider === m.id}
                  onClick={() => setProvider(m.id)}
                  className={`rounded-2xl px-3.5 py-3 border text-start transition-mochi-ui disabled:opacity-40 ${
                    provider === m.id
                      ? 'border-[color:var(--mochi-blue)] bg-[var(--mochi-surface)]'
                      : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/60'
                  }`}
                >
                  <div className="text-xs font-bold text-[color:var(--mochi-text)]">{m.label}</div>
                  <div className="text-[11px] text-[color:var(--mochi-text-muted)] mt-0.5">{m.sub}</div>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-extrabold text-[color:var(--mochi-text)]">{w.choosePackTitle}</h2>
            <TopupPackGrid packs={packs} selectedId={selectedId} provider={provider} onSelect={setSelectedId} labels={w} />
          </section>

          <TopupInfoCards labels={w} onNavigateTab={onNavigateTab} />
        </div>

        <TopupCheckoutSidebar
          selectedPack={selectedPack}
          provider={provider}
          methodLabel={methodLabel}
          liveGatewayReady={liveGatewayReady}
          busy={busy}
          activeOrder={activeOrder}
          notice={notice}
          labels={w}
          onCheckout={() => void handleCheckout()}
          onSandboxSettle={() => void handleSandboxSettle()}
        />
      </div>

      {orders.length > 0 && (
        <p className="text-[11px] text-[color:var(--mochi-text-muted)] text-center">
          {w.recentTransactions}: {orders.length}
        </p>
      )}
    </div>
  );
};

export default TopupPage;
