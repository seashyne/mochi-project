// M30 global OrderedDataStore Top-N leaderboard display inside /games/:id.

import React, { useEffect, useState } from 'react';
import { Loader2, Trophy } from 'lucide-react';
import { globalStoreApi, type OrderedDataEntry } from '../../api/platformM30';
import { useI18n } from '../../i18n/context';

export interface GameLeaderboardSectionProps {
  gameId: string;
  storeName?: string;
}

export const GameLeaderboardSection: React.FC<GameLeaderboardSectionProps> = ({
  gameId,
  storeName = 'global_wins'
}) => {
  const { t } = useI18n();
  const [store, setStore] = useState(storeName);
  const [entries, setEntries] = useState<OrderedDataEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    globalStoreApi
      .getOrderedSorted(gameId, store, 15, false)
      .then((res) => {
        if (active && Array.isArray(res?.entries)) setEntries(res.entries);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [gameId, store]);

  return (
    <div className="mochi-card-soft space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>{t.pages.gameDetailsLeaderboard}</span>
        </div>
        <select
          value={store}
          onChange={(e) => setStore(e.target.value)}
          className="mochi-input text-xs py-1 px-2"
        >
          <option value="global_wins">Wins</option>
          <option value="global_score">Score</option>
          <option value="best_time">Points</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-tone-accent" /></div>
      ) : entries.length === 0 ? (
        <p className="text-xs text-[color:var(--mochi-text-sub)] py-4 text-center">{t.pages.leaderboardEmpty}</p>
      ) : (
        <ol className="divide-y divide-[color:var(--mochi-border)]">
          {entries.map((entry, idx) => (
            <li key={entry.key} className="flex items-center justify-between py-2 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono font-bold text-[color:var(--mochi-text-muted)] w-6">#{idx + 1}</span>
                <span className="font-semibold text-[color:var(--mochi-text)] truncate">{entry.key}</span>
              </div>
              <span className="font-mono font-bold text-tone-accent">{entry.value.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
