// Creator Wallet, DevEx Payout request form, payout history, and recent sales ledger.

import React, { useState } from 'react';
import { Coins, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import type { CreatorAnalyticsDashboard, CreatorRecentSale } from '../../api/platformM30';
import { paymentsApi, type PayoutRequest } from '../../api/payments';

export interface StudioSalesAndPayoutsTabProps {
  analytics: CreatorAnalyticsDashboard | null;
  recentSales: CreatorRecentSale[];
  payouts: PayoutRequest[];
  token: string | null;
  onPayoutCreated: (payout: PayoutRequest) => void;
}

export const StudioSalesAndPayoutsTab: React.FC<StudioSalesAndPayoutsTabProps> = ({
  analytics, recentSales, payouts, token, onPayoutCreated
}) => {
  const [coins, setCoins] = useState('5000');
  const [method, setMethod] = useState<'promptpay' | 'bank' | 'paypal'>('promptpay');
  const [destination, setDestination] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const earned = analytics?.wallet.earnedBalance ?? 0;
  const pending = analytics?.wallet.earnedPending ?? 0;

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !destination.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await paymentsApi.requestPayout(
        { coinsRequested: Math.trunc(Number(coins) || 0), method, destination: destination.trim() },
        token
      );
      onPayoutCreated(res.payout);
      setDestination('');
      setFeedback({ kind: 'ok', text: `Payout request submitted (${res.payout.coinsRequested.toLocaleString()} MC).` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to submit payout request' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="studio-sales-payouts-tab" className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-3">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-studio-accent" />
            <h3 className="text-xs font-bold text-studio-text">Creator Wallet &amp; DevEx Payout</h3>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-lg bg-studio-bg border border-studio-border">
              <div className="text-[11px] text-studio-muted">Withdrawable Earned</div>
              <div className="text-lg font-extrabold font-mono text-studio-accent">{earned.toLocaleString()} MC</div>
            </div>
            <div className="p-3 rounded-lg bg-studio-bg border border-studio-border">
              <div className="text-[11px] text-studio-muted">Escrow Pending</div>
              <div className="text-lg font-extrabold font-mono text-studio-text">{pending.toLocaleString()} MC</div>
            </div>
          </div>

          <form onSubmit={(e) => void handleRequestPayout(e)} className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 block">
                <span className="text-[11px] text-studio-muted">Coins to Cash Out</span>
                <input
                  type="number"
                  min={1000}
                  value={coins}
                  onChange={(e) => setCoins(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-xs font-mono text-studio-text"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] text-studio-muted">Method</span>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'promptpay' | 'bank' | 'paypal')}
                  className="w-full px-3 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-xs text-studio-text"
                >
                  <option value="promptpay">PromptPay (THB)</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="paypal">PayPal (USD)</option>
                </select>
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="text-[11px] text-studio-muted">PromptPay / Account / PayPal Email</span>
              <input
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="08x-xxx-xxxx or creator@email.com"
                className="w-full px-3 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-xs text-studio-text"
              />
            </label>
            {feedback && (
              <p className={`text-[11px] font-medium ${feedback.kind === 'ok' ? 'text-studio-success' : 'text-studio-danger'}`}>
                {feedback.text}
              </p>
            )}
            <button
              type="submit"
              disabled={!token || submitting || !destination.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-studio-accent text-studio-on-accent text-xs font-bold disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CreditCard className="w-3.5 h-3.5" />}
              <span>Request Creator Payout</span>
            </button>
          </form>
        </div>

        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-studio-success" />
            <h3 className="text-xs font-bold text-studio-text">Payout Requests History</h3>
          </div>
          {payouts.length === 0 ? (
            <p className="text-xs text-studio-muted py-6 text-center">No payout requests yet.</p>
          ) : (
            <div className="divide-y divide-studio-border/60 text-xs max-h-56 overflow-y-auto studio-scroll">
              {payouts.map((req) => (
                <div key={req.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-studio-text">{req.coinsRequested.toLocaleString()} MC</div>
                    <div className="text-[10px] text-studio-muted truncate">{req.destinationMethod} · {req.destinationMasked}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-studio-bg border border-studio-border text-[10px] uppercase font-semibold text-studio-text">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-studio-muted">Recent Sales Ledger</h3>
        {recentSales.length === 0 ? (
          <p className="text-xs text-studio-muted py-4 text-center">No GamePass or DevProduct sales recorded yet.</p>
        ) : (
          <div className="divide-y divide-studio-border/60 text-xs">
            {recentSales.map((sale) => (
              <div key={sale.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-studio-text">{sale.productName}</span>
                  <span className="text-studio-muted ms-2 text-[11px]">{sale.gameTitle}</span>
                  <span className="ms-2 px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border text-[10px] uppercase text-studio-muted">
                    {sale.productType}
                  </span>
                </div>
                <div className="font-mono text-end">
                  <span className="text-studio-success font-bold">+{sale.creatorPayout} MC</span>
                  <span className="text-studio-muted ms-2 text-[10px]">({sale.priceCoins} gross · {sale.createdAt.slice(0, 10)})</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
