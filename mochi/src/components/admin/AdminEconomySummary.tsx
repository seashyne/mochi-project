// Admin backoffice economy telemetry, mature escrow release trigger, and KYC review panel.

import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldCheck, Wallet, XCircle } from 'lucide-react';
import { paymentsApi } from '../../api/payments';

interface EconomySummaryState {
  totals: Record<string, number>;
  pendingEscrow: { pending_coins: number; pending_count: number };
  pendingPayouts: { pending_coins: number; pending_count: number };
}

interface KycRow {
  userId: string;
  legalName?: string;
  country?: string;
  status: string;
}

export const AdminEconomySummary: React.FC<{ onMutated?: () => void }> = ({ onMutated }) => {
  const [summary, setSummary] = useState<EconomySummaryState | null>(null);
  const [kycRows, setKycRows] = useState<KycRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sumRes, kycRes] = await Promise.all([
        paymentsApi.getAdminEconomySummary(),
        paymentsApi.listAdminKyc('pending')
      ]);
      setSummary(sumRes);
      setKycRows(kycRes);
    } catch {
      /* retain last loaded snapshot */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReleaseEscrow = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await paymentsApi.releaseAdminEscrow();
      const count = res.releasedCount ?? 0;
      const coins = res.releasedCoins ?? 0;
      setNotice(`Released ${count} escrow entries (${coins.toLocaleString()} MC).`);
      await load();
      onMutated?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Escrow release failed');
    } finally {
      setBusy(false);
    }
  };

  const handleKyc = async (userId: string, action: 'verify' | 'reject') => {
    setBusy(true);
    setNotice(null);
    try {
      await paymentsApi.reviewAdminKyc(userId, action);
      setNotice(`KYC ${action === 'verify' ? 'verified' : 'rejected'} for ${userId}.`);
      await load();
      onMutated?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'KYC review failed');
    } finally {
      setBusy(false);
    }
  };

  const totals = summary?.totals ?? {};
  const cards = [
    { label: 'Gross Volume', value: `${(totals.gross_coins ?? 0).toLocaleString()} MC`, tone: 'text-[color:var(--mochi-text)]' },
    { label: 'Platform Fee', value: `${(totals.platform_fee ?? 0).toLocaleString()} MC`, tone: 'text-emerald-500 dark:text-emerald-400' },
    { label: 'Pending Escrow', value: `${(summary?.pendingEscrow.pending_coins ?? 0).toLocaleString()} MC`, tone: 'text-amber-500 dark:text-amber-400' },
    { label: 'Pending Payouts', value: `${(summary?.pendingPayouts.pending_coins ?? 0).toLocaleString()} MC`, tone: 'text-[color:var(--mochi-blue-hover,var(--mochi-blue))]' }
  ];

  return (
    <div className="space-y-4" data-testid="admin-economy-summary">
      <div className="rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border)] p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">Platform Economy Ledger</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReleaseEscrow()}
              className="mochi-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
            >
              Release Mature Escrow
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void load()}
              aria-label="Refresh economy summary"
              className="mochi-btn-secondary p-1.5 rounded-lg disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => (
            <div key={c.label} className="rounded-xl p-3.5 bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)]">
              <div className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)] uppercase tracking-wider">
                {c.label}
              </div>
              <div className={`mt-1 text-lg font-black font-mono tabular-nums ${c.tone}`}>{c.value}</div>
            </div>
          ))}
        </div>

        {notice && (
          <p className="text-xs font-medium text-[color:var(--mochi-blue-hover,var(--mochi-blue))]">{notice}</p>
        )}
      </div>

      {kycRows.length > 0 && (
        <div className="rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border)] p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[color:var(--mochi-text)]">Creator KYC Queue ({kycRows.length})</h3>
          </div>
          <div className="space-y-2">
            {kycRows.map((row) => (
              <div key={row.userId} className="p-3 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[color:var(--mochi-text)]">{row.legalName || row.userId}</div>
                  <div className="font-mono text-[11px] text-[color:var(--mochi-text-muted)]">
                    {row.userId} {row.country ? `· ${row.country}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleKyc(row.userId, 'verify')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" /> Verify
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleKyc(row.userId, 'reject')}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-semibold inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
