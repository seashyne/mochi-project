// Dedicated Settings card showing active devices & windows signed into the same Mochi account.
import React, { useState } from 'react';
import { Laptop, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountSessionsStore } from '../../store/useAccountSessionsStore';
import { AccountSessionsStrip } from '../common/AccountSessionsStrip';

export const AccountSessionsCard: React.FC = () => {
  const { t } = useI18n();
  const p = t.pages;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const isLoading = useAccountSessionsStore((s) => s.isLoading);
  const refreshSessions = useAccountSessionsStore((s) => s.refreshSessions);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!user) return null;

  return (
    <section data-testid="settings-active-sessions-card" className="mochi-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="mochi-icon-badge shrink-0">
            <Laptop className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[color:var(--mochi-text)]">
              {p.activeDevicesTitle}
            </h2>
            <p className="mochi-page-sub">{p.activeDevicesHint}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => void refreshSessions(token)}
          aria-label={p.activeDevicesTitle}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {statusMsg && (
        <p role="status" className="text-xs text-emerald-500 font-semibold">
          {statusMsg}
        </p>
      )}

      <AccountSessionsStrip onStatusMessage={setStatusMsg} />
    </section>
  );
};
