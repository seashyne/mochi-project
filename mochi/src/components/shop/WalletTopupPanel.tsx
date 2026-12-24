// M34 Coin Pack top-up & Creator DevEx cashout panels embedded inside WalletModal.

import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard } from 'lucide-react';
import { CoinIcon } from '../common/CoinIcon';
import { paymentsApi, type CoinPack, type PayoutRequest, type TopupOrder } from '../../api/payments';
import { useOptionalI18n } from '../../i18n/context';
import { bundledCatalog } from '../../i18n/registry';
import { useAuthStore } from '../../store/useAuthStore';

export interface WalletTopupPanelProps {
  mode: 'topup' | 'payout';
  token?: string;
  earnedBalance: number;
  onWalletUpdated: () => void;
}

export const WalletTopupPanel: React.FC<WalletTopupPanelProps> = ({
  mode,
  token,
  earnedBalance,
  onWalletUpdated
}) => {
  const i18n = useOptionalI18n();
  const p = (i18n?.t ?? bundledCatalog('en')).pages;
  const updateUser = useAuthStore((s) => s.updateUser);
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [minPayout, setMinPayout] = useState(1000);
  const [providers, setProviders] = useState({ stripe: false, promptpay: false, sandbox: false });
  const [provider, setProvider] = useState<'promptpay' | 'stripe' | 'sandbox'>('promptpay');
  const [activeOrder, setActiveOrder] = useState<TopupOrder | null>(null);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [coinsInput, setCoinsInput] = useState('1000');
  const [method, setMethod] = useState<'promptpay' | 'bank' | 'paypal'>('promptpay');
  const [destination, setDestination] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    paymentsApi.getPacks().then((res) => {
      if (Array.isArray(res.packs)) setPacks(res.packs);
      if (typeof res.minPayoutCoins === 'number') setMinPayout(res.minPayoutCoins);
      if (res.providers) {
        setProviders(res.providers);
        if (res.providers.sandbox && !res.providers.promptpay && !res.providers.stripe) {
          setProvider('sandbox');
        }
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode === 'payout' && token) {
      paymentsApi.listMyPayouts(token).then(setPayouts).catch(() => {});
    }
  }, [mode, token]);

  const startCheckout = async (packId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const order = await paymentsApi.createCheckout({ packId, provider, currency: provider === 'promptpay' ? 'THB' : 'USD' }, token);
      setActiveOrder(order);
      setNotice(`${order.id} (${order.providerRef})`);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setBusy(false);
    }
  };

  const settleSandbox = async () => {
    if (!activeOrder) return;
    setBusy(true);
    try {
      const res = await paymentsApi.completeSandboxOrder(activeOrder.id, token);
      setActiveOrder(res.order);
      updateUser({ coins: res.balance });
      setNotice(`${res.balance.toLocaleString()} MC`);
      onWalletUpdated();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to settle');
    } finally {
      setBusy(false);
    }
  };

  const submitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await paymentsApi.requestPayout({ coinsRequested: Number(coinsInput) || minPayout, method, destination }, token);
      setPayouts((prev) => [res.payout, ...prev]);
      updateUser({ coins: res.balance });
      setDestination('');
      onWalletUpdated();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Payout request failed');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'topup') {
    return (
      <div className="space-y-3" data-testid="wallet-topup-panel">
        <div className="flex items-center gap-1.5 text-xs">
          {(['promptpay', 'stripe', ...(providers.sandbox ? ['sandbox' as const] : [])] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setProvider(key)}
              data-active={provider === key}
              className="mochi-tab text-xs capitalize"
            >
              {key}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              disabled={busy}
              onClick={() => void startCheckout(pack.id)}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-amber-500/50 text-start space-y-1 transition-colors disabled:opacity-50"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                <span className="inline-flex items-center gap-1"><CoinIcon className="w-4 h-4" /> {pack.coins}</span>
                {pack.bonusCoins > 0 && <span className="text-[10px] text-emerald-500">+{pack.bonusCoins}</span>}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{provider === 'promptpay' ? `THB ${(pack.thbSatang / 100).toFixed(0)}` : `$${(pack.usdCents / 100).toFixed(2)}`}</span>
                <CreditCard className="w-3 h-3" />
              </div>
            </button>
          ))}
        </div>

        {activeOrder && activeOrder.provider === 'sandbox' && activeOrder.status === 'pending' && (
          <button type="button" onClick={() => void settleSandbox()} disabled={busy} className="mochi-btn-primary w-full py-2 rounded-xl text-xs font-bold">
            {p.walletSandboxSettle}
          </button>
        )}
        {notice && <p className="text-[11px] text-sky-500 font-mono truncate">{notice}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="wallet-payout-panel">
      <form onSubmit={submitPayout} className="space-y-2">
        <div className="flex gap-2">
          <input
            type="number"
            min={minPayout}
            max={Math.max(minPayout, earnedBalance)}
            value={coinsInput}
            onChange={(e) => setCoinsInput(e.target.value)}
            className="mochi-input w-28 text-xs font-mono"
          />
          <select value={method} onChange={(e) => setMethod(e.target.value as 'promptpay' | 'bank' | 'paypal')} className="mochi-input text-xs">
            <option value="promptpay">PromptPay</option>
            <option value="bank">Bank</option>
            <option value="paypal">PayPal</option>
          </select>
        </div>
        <input
          type="text"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder={p.walletPayoutDestPlaceholder}
          className="mochi-input w-full text-xs"
        />
        <button type="submit" disabled={busy || earnedBalance < minPayout || !destination.trim()} className="mochi-btn-primary w-full py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50">
          <Banknote className="w-3.5 h-3.5" /> {p.walletPayoutSubmit}
        </button>
      </form>
      {notice && <p className="text-[11px] text-rose-400">{notice}</p>}
      <div className="max-h-28 overflow-y-auto space-y-1.5">
        {payouts.map((req) => (
          <div key={req.id} className="flex items-center justify-between text-[11px] p-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
            <span className="font-mono">{req.coinsRequested} MC -&gt; {req.destinationMasked}</span>
            <span className="inline-flex items-center gap-1 uppercase font-bold text-emerald-500">
              <CheckCircle2 className="w-3 h-3" /> {req.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
