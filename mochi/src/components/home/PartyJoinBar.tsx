// Compact Party Code join strip for Home Lobby and Friends Page:
// Resolves a 6-character Party Code via /api/v1/parties/:code and drops
// the player directly into the host's exact game world & room shard.

import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Ticket, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { partiesApi } from '../../api/parties';

export interface PartyJoinBarProps {
  onJoinParty: (gameId: string, shard: number) => void;
  inGameFriendsCount?: number;
  compact?: boolean;
}

export const PartyJoinBar: React.FC<PartyJoinBarProps> = ({
  onJoinParty,
  inGameFriendsCount = 0,
  compact = false
}) => {
  const { t: { pages: p } } = useI18n();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean || joining) return;
    setJoining(true);
    setError(null);
    try {
      const party = await partiesApi.resolve(clean);
      setCode('');
      onJoinParty(party.gameId, party.shard);
    } catch {
      setError(p.partyJoinFailed);
    } finally {
      setJoining(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      data-testid="party-join-bar"
      className={`rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-card)] ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      } space-y-2`}
    >
      <div className={`flex flex-col justify-between gap-2.5 ${compact ? '' : 'sm:flex-row sm:items-center'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex items-center justify-center text-[color:var(--mochi-blue)] shrink-0">
            <Ticket className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold text-[color:var(--mochi-text)]">
                {p.partyJoinTitle}
              </span>
              {inGameFriendsCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 text-[10px] font-bold tabular-nums">
                  <Users className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{inGameFriendsCount} {p.partyInGame}</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-[color:var(--mochi-text-muted)]">
              {p.partyJoinHint}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
              setError(null);
            }}
            placeholder={p.partyCode}
            aria-label={p.partyCode}
            data-testid="party-code-input"
            className="mochi-input-soft min-w-0 flex-1 w-40 h-9 px-3 text-xs font-mono font-bold tracking-wider uppercase"
          />
          <button
            type="submit"
            disabled={!code.trim() || joining}
            data-testid="party-join-submit"
            className="mochi-btn-primary h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            {joining ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{p.partyJoinButton}</span>
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-400 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </form>
  );
};
