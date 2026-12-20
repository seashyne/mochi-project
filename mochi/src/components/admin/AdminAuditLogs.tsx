// Immutable Administrative Audit Log Table View

import React from 'react';
import { ScrollText, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { AdminAuditLogItem } from '../../api/types';

export interface AdminAuditLogsProps {
  logs: AdminAuditLogItem[];
  total: number;
  page: number;
  limit: number;
  isLoading: boolean;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
}

// Formats JSON audit payloads into readable single-line key-value summaries
function summarizeDetails(raw: string): string {
  if (!raw) return '--';
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.entries(parsed as Record<string, unknown>)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join(' | ');
    }
  } catch {
    // Plain text detail string
  }
  return raw;
}

function actionPillClass(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes('BAN') || upper.includes('REJECT') || upper.includes('SUSPEND')) {
    return 'bg-rose-500/15 border-rose-500/30 text-rose-300';
  }
  if (upper.includes('PUBLISH') || upper.includes('APPROVE') || upper.includes('UNBAN')) {
    return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
  }
  return 'bg-tone-accent/15 border-tone-accent/30 text-tone-accent';
}

// Renders paginated, append-only security and moderation audit entries
export const AdminAuditLogs: React.FC<AdminAuditLogsProps> = ({
  logs,
  total,
  page,
  limit,
  isLoading,
  onPageChange,
  onRefresh
}) => {
  const { t } = useI18n();
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));

  return (
    <div className="rounded-2xl bg-[var(--mochi-panel)] backdrop-blur-md border border-[color:var(--mochi-border)] overflow-hidden shadow-sm">
      <div className="p-4 border-b border-[color:var(--mochi-border)] flex items-center justify-between">
        <div className="flex items-center gap-x-2.5">
          <ScrollText className="w-4 h-4 text-tone-accent" />
          <h3 className="text-sm font-bold text-[color:var(--mochi-text)]">{t.admin.auditHeader}</h3>
          <span className="px-2 py-0.5 rounded-full bg-[var(--mochi-card)] text-[11px] font-mono text-[color:var(--mochi-text)] dark:text-[color:var(--mochi-text-muted)]">
            {total.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-x-1.5 px-3 py-1.5 rounded-xl bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] dark:bg-[var(--mochi-card)] dark:hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] text-xs text-[color:var(--mochi-text)] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{t.admin.refresh}</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-[color:var(--mochi-border)] text-[11px] uppercase tracking-wider text-[color:var(--mochi-text-muted)] bg-[var(--mochi-surface)]">
              <th className="py-3 px-4 font-semibold">Timestamp</th>
              <th className="py-3 px-4 font-semibold">Admin</th>
              <th className="py-3 px-4 font-semibold">Action</th>
              <th className="py-3 px-4 font-semibold">Target</th>
              <th className="py-3 px-4 font-semibold">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[color:var(--mochi-text-muted)] font-mono">
                  No administrative audit entries found.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--mochi-card)] transition-colors">
                  <td className="py-3 px-4 font-mono text-[11px] text-[color:var(--mochi-text-muted)] whitespace-nowrap">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : '--'}
                  </td>
                  <td className="py-3 px-4 font-semibold text-[color:var(--mochi-text)]">
                    {log.adminUsername || log.adminId}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold ${actionPillClass(
                        log.action
                      )}`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[color:var(--mochi-text-sub)]">
                    {log.targetType}:{log.targetId}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[color:var(--mochi-text-muted)] max-w-md truncate">
                    {summarizeDetails(log.details)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 border-t border-[color:var(--mochi-border)] flex items-center justify-between text-xs text-[color:var(--mochi-text-muted)]">
        <span className="font-mono">
          Page {page} / {totalPages}
        </span>
        <div className="flex items-center gap-x-2">
          <button
            type="button"
            disabled={page <= 1 || isLoading}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="p-1.5 rounded-lg bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages || isLoading}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="p-1.5 rounded-lg bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminAuditLogs;
