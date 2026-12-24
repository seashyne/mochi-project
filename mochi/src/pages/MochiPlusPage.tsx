// Full-page Mochi Plus storefront (/plus): live plan pricing, payment method picker,
// Theme Store showcase, perks grid, and sticky subscription checkout sidebar.

import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';
import { paymentsApi, type TopupOrder } from '../api/payments';
import { CommerceTabsBar, type CommerceSection } from '../components/shop/CommerceTabsBar';
import { PlusBenefitsSection } from '../components/shop/PlusBenefitsSection';
import { PlusCheckoutSidebar } from '../components/shop/PlusCheckoutSidebar';
import { BetaBillingBanner } from '../components/shop/BetaBillingBanner';

type PlusProvider = 'promptpay' | 'stripe' | 'sandbox';

export interface MochiPlusPageProps {
  onNavigateTab?: (tab: CommerceSection) => void;
  onOpenAuth?: () => void;
}

const DEFAULT_PLAN = {
  id: 'mochi_plus_monthly',
  monthlyCoinsGrant: 450,
  priceThbSatang: 14900,
  priceUsdCents: 499,
  allThemesFree: true
};

export const MochiPlusPage: React.FC<MochiPlusPageProps> = ({ onNavigateTab, onOpenAuth }) => {
  const { t } = useI18n();
  const p = t.pages;
  const w = t.wallet;
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const updateUser = useAuthStore((state) => state.updateUser);
  const isPlusMember = useSocialStore((state) => state.isPlusMember);
  const syncFromCloud = useSocialStore((state) => state.syncFromCloud);

  const [plan, setPlan] = useState(DEFAULT_PLAN);
  const [providers, setProviders] = useState<{ stripe: boolean; promptpay: boolean; sandbox: boolean }>({
    stripe: false, promptpay: false, sandbox: false
  });
  const [provider, setProvider] = useState<PlusProvider>('promptpay');
  const [activeOrder, setActiveOrder] = useState<TopupOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    paymentsApi.getPlusPlan().then((res) => {
      if (cancelled) return;
      if (res.plan) setPlan(res.plan);
      const prov = res.providers ?? { stripe: false, promptpay: false, sandbox: false };
      setProviders(prov);
      if (!prov.promptpay) {
        setProvider(prov.stripe ? 'stripe' : prov.sandbox ? 'sandbox' : 'promptpay');
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const liveGatewayReady = provider === 'stripe' ? providers.stripe : provider === 'promptpay' ? providers.promptpay : false;
  const methodLabel = provider === 'promptpay' ? w.methodPromptPay : provider === 'stripe' ? w.methodStripe : w.methodSandbox;
  const methods: { id: PlusProvider; label: string; sub: string; enabled: boolean }[] = [
    { id: 'promptpay', label: w.methodPromptPay, sub: w.methodPromptPaySub, enabled: providers.promptpay },
    { id: 'stripe', label: w.methodStripe, sub: w.methodStripeSub, enabled: providers.stripe },
    { id: 'sandbox', label: w.methodSandbox, sub: w.methodSandboxSub, enabled: providers.sandbox }
  ];

  const handleSubscribe = async () => {
    if (!user || !token) { onOpenAuth?.(); return; }
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const order = await paymentsApi.createPlusCheckout(
        { provider, currency: provider === 'promptpay' ? 'THB' : 'USD' },
        token
      );
      setActiveOrder(order);
      setNotice({ kind: 'info', text: w.orderPendingHint });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : w.gatewaySetupNotice });
    } finally {
      setBusy(false);
    }
  };

  const handleSandboxSettle = async () => {
    if (!token || !activeOrder || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await paymentsApi.completePlusSandbox(activeOrder.id, token);
      if (typeof res.balance === 'number') updateUser({ coins: res.balance });
      await syncFromCloud(token);
      setActiveOrder(null);
      setNotice({ kind: 'ok', text: w.plusActivatedNotice });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : w.gatewaySetupNotice });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!token || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await paymentsApi.cancelPlus(token);
      await syncFromCloud(token);
      setNotice({ kind: 'info', text: w.plusCancelledNotice });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : p.plusDeactivate });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="plus-page" className="max-w-6xl mx-auto w-full px-3 sm:px-5 py-5 space-y-6">
      <CommerceTabsBar active="plus" onNavigateTab={onNavigateTab} />

      <header className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider text-amber-400 uppercase">
          <Crown className="w-4 h-4" aria-hidden="true" />
          <span>MOCHI PLUS</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-[color:var(--mochi-text)] tracking-tight">{p.plusTitle}</h1>
        <p className="text-sm text-[color:var(--mochi-text-sub)] max-w-2xl">{w.plusHeroSub}</p>
      </header>

      {!providers.promptpay && !providers.stripe && !providers.sandbox && (
        <BetaBillingBanner labels={w} />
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
                  className={`rounded-2xl px-3.5 py-3 border text-start transition-colors disabled:opacity-40 ${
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

          <PlusBenefitsSection
            labels={w}
            onOpenThemes={onNavigateTab ? () => onNavigateTab('themes') : undefined}
          />
        </div>

        <PlusCheckoutSidebar
          isPlusMember={isPlusMember}
          provider={provider}
          methodLabel={methodLabel}
          priceThbSatang={plan.priceThbSatang}
          priceUsdCents={plan.priceUsdCents}
          monthlyCoinsGrant={plan.monthlyCoinsGrant}
          liveGatewayReady={liveGatewayReady}
          busy={busy}
          activeOrder={activeOrder}
          notice={notice}
          labels={w}
          onSubscribe={() => void handleSubscribe()}
          onSandboxSettle={() => void handleSandboxSettle()}
          onCancel={() => void handleCancel()}
          onOpenThemes={onNavigateTab ? () => onNavigateTab('themes') : undefined}
        />
      </div>
    </div>
  );
};

export default MochiPlusPage;
