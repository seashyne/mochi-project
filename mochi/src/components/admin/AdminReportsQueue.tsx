// M33 Trust & Safety Reports Queue tab inside AdminPortal backed by D1 `player_reports`.

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, Check, Flag, ShieldAlert, XCircle } from 'lucide-react';
import { defaultApiClient } from '../../api/client';
import { getStoredToken } from '../../api/auth';

export interface AdminReportRecord {
  id: string;
  reporterUsername: string;
  targetType: 'player' | 'world' | 'asset';
  targetUserId?: string | null;
  targetUsername?: string | null;
  gameId?: string | null;
  category: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface AdminReportsQueueProps {
  onMutated?: () => void;
}

export const AdminReportsQueue: React.FC<AdminReportsQueueProps> = ({ onMutated }) => {
  const [reports, setReports] = useState<AdminReportRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'dismissed' | 'all'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = getStoredToken();
    try {
      const res = await defaultApiClient.get<{ ok: boolean; reports: AdminReportRecord[] }>(
        `/api/v1/admin/reports?status=${encodeURIComponent(statusFilter)}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
      );
      if (Array.isArray(res?.reports)) setReports(res.reports);
    } catch { /* retain */ }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, action: 'resolve' | 'dismiss' | 'ban_user' | 'suspend_game') => {
    const token = getStoredToken();
    setBusyId(id);
    try {
      await defaultApiClient.post(
        `/api/v1/admin/reports/${encodeURIComponent(id)}/resolve`,
        { action },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
      );
      await load();
      onMutated?.();
    } catch { /* ignore */ } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[color:var(--mochi-text)] flex items-center gap-2">
          <Flag className="w-4 h-4 text-rose-400" /> Trust & Safety Reports Queue
        </h2>
        <div className="flex items-center gap-1.5">
          {(['open', 'resolved', 'dismissed', 'all'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-lg text-xs font-bold capitalize ${
                statusFilter === s ? 'bg-tone-accent text-tone-on-accent' : 'bg-[var(--mochi-surface)] text-[color:var(--mochi-text-muted)]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border)] p-8 text-center text-xs text-[color:var(--mochi-text-muted)]">
          No reports matching "{statusFilter}".
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 font-bold uppercase text-[10px]">
                    {rep.category}
                  </span>
                  <span className="font-bold text-[color:var(--mochi-text)]">
                    {rep.targetType === 'player'
                      ? `@${rep.targetUsername || rep.targetUserId}`
                      : rep.targetType === 'asset'
                        ? `Asset ${rep.targetUserId}`
                        : `World ${rep.gameId}`}
                  </span>
                  <span className="text-[color:var(--mochi-text-muted)]">by @{rep.reporterUsername}</span>
                  <span className="font-mono text-[10px] text-[color:var(--mochi-text-muted)]">{rep.createdAt.slice(0, 10)}</span>
                </div>
                <p className="text-xs text-[color:var(--mochi-text-sub)]">{rep.description}</p>
              </div>

              {rep.status === 'open' && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {rep.targetType === 'player' && rep.targetUserId && (
                    <button type="button" disabled={busyId === rep.id} onClick={() => void act(rep.id, 'ban_user')} className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 text-[11px] font-bold inline-flex items-center gap-1">
                      <Ban className="w-3 h-3" /> Ban
                    </button>
                  )}
                  {rep.gameId && (
                    <button type="button" disabled={busyId === rep.id} onClick={() => void act(rep.id, 'suspend_game')} className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 text-[11px] font-bold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Suspend Map
                    </button>
                  )}
                  <button type="button" disabled={busyId === rep.id} onClick={() => void act(rep.id, 'resolve')} className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-[11px] font-bold inline-flex items-center gap-1">
                    <Check className="w-3 h-3" /> Resolve
                  </button>
                  <button type="button" disabled={busyId === rep.id} onClick={() => void act(rep.id, 'dismiss')} className="px-2.5 py-1.5 rounded-lg bg-[var(--mochi-card)] text-[color:var(--mochi-text-muted)] text-[11px] font-bold inline-flex items-center gap-1">
                    <XCircle className="w-3 h-3" /> Dismiss
                  </button>
                </div>
              )}
              {rep.status !== 'open' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[color:var(--mochi-text-muted)] capitalize shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" /> {rep.status}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
