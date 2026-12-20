// M30 Private Servers panel inside /games/:id Servers tab: reserve VIP room & join by invite code.

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Lock, Plus } from 'lucide-react';
import { teleportApi, type PrivateServerInfo } from '../../api/platformM30';
import type { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';

export interface PrivateServersSectionProps {
  game: GameSummary;
  onJoinPrivateServer: (game: GameSummary, accessCode: string) => void;
  onRequireAuth?: () => void;
}

export const PrivateServersSection: React.FC<PrivateServersSectionProps> = ({
  game,
  onJoinPrivateServer,
  onRequireAuth
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((s) => s.token);
  const [servers, setServers] = useState<PrivateServerInfo[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) { setServers([]); return; }
    try {
      const res = await teleportApi.listPrivateServers(game.id, token);
      if (Array.isArray(res?.servers)) setServers(res.servers);
    } catch { /* ignore */ }
  }, [game.id, token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleReserve = async () => {
    if (!token) { onRequireAuth?.(); return; }
    setBusy(true);
    try {
      const res = await teleportApi.reservePrivateServer(game.id, token, `${game.title} VIP`);
      if (res?.server) setServers((prev) => [res.server, ...prev]);
    } catch { /* ignore */ } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) { onRequireAuth?.(); return; }
    const clean = inviteCode.trim();
    if (clean) onJoinPrivateServer(game, clean);
  };

  return (
    <div className="mochi-card-soft space-y-3 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          <Lock className="w-3.5 h-3.5 text-tone-accent" />
          <span>{p.privateServersTitle}</span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReserve()}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{p.createPrivateServer}</span>
        </button>
      </div>

      <form onSubmit={handleJoinCode} className="flex gap-2">
        <input
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
          placeholder={p.joinByCodePlaceholder}
          className="mochi-input flex-1 text-xs"
        />
        <button type="submit" className="mochi-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0">
          <KeyRound className="w-3.5 h-3.5" />
          <span>{p.joinPrivateServer}</span>
        </button>
      </form>

      {servers.length > 0 && (
        <div className="space-y-2 pt-1">
          {servers.map((srv) => (
            <div key={srv.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--mochi-surface-2)] text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[color:var(--mochi-text)] truncate">{srv.name}</p>
                <p className="font-mono text-[11px] text-[color:var(--mochi-text-muted)] truncate">{srv.accessCode}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  title="Copy invite code"
                  onClick={() => void navigator.clipboard?.writeText(srv.accessCode)}
                  className="mochi-btn-secondary p-2 rounded-lg"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onJoinPrivateServer(game, srv.accessCode)}
                  className="mochi-btn-primary px-3 py-1.5 rounded-lg font-bold"
                >
                  {p.joinPrivateServer}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
