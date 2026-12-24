// M34 Admin Creator DevEx Cashout Review Queue & Platform Economy Overview inside AdminPortal.

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Check, CheckCircle2, XCircle } from 'lucide-react';
import { paymentsApi, type PayoutRequest } from '../../api/payments';
import { AdminEconomySummary } from './AdminEconomySummary';

export interface AdminPayoutsQueueProps {
  onMutated?: () => void;
}

export const AdminPayoutsQueue: React.FC<AdminPayoutsQueueProps> = ({ onMutated }) => {
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'paid' | 'rejected' | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await paymentsApi.listAdminPayouts(statusFilter);
      setPayouts(list);
    } catch { /* retain */ }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = async (id: string, action: 'approve' | 'reject' | 'mark_paid') => {
    setBusyId(id);
    try {
      await paymentsApi.reviewAdminPayout(id, action);
      await load();
      onMutated?.();
    } catch { /* ignore */ } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdminEconomySummary onMutated={onMutated} />

      <div className="rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border)] p-6 space-y-4 shadow-sm" data-testid="admin-payouts-queue">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">Creator DevEx Payout Queue</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {(['pending', 'approved', 'paid', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                data-active={statusFilter === st}
                className="mochi-tab text-xs capitalize"
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {payouts.length === 0 ? (
          <div className="text-center py-8 text-xs text-[color:var(--mochi-text-muted)]">No creator payout requests in this queue.</div>
        ) : (
          <div className="space-y-2.5">
            {payouts.map((req) => (
              <div key={req.id} className="p-4 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-[color:var(--mochi-text)]">
                    {req.coinsRequested.toLocaleString()} MC (${(req.payoutUsdCents / 100).toFixed(2)})
                  </p>
                  <p className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">
                    {req.creatorId} · {req.destinationMethod} {req.destinationMasked} · {req.status}
                  </p>
                </div>
                {req.status !== 'paid' && req.status !== 'rejected' && (
                  <div className="flex items-center gap-1.5">
                    {req.status === 'pending' && (
                      <button type="button" disabled={busyId === req.id} onClick={() => void review(req.id, 'approve')} className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-400 text-xs font-semibold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" /> Approve
                      </button>
                    )}
                    <button type="button" disabled={busyId === req.id} onClick={() => void review(req.id, 'mark_paid')} className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Mark Paid
                    </button>
                    <button type="button" disabled={busyId === req.id} onClick={() => void review(req.id, 'reject')} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-semibold inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
