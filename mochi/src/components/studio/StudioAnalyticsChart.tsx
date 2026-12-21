// 14-day revenue trend chart & per-experience performance table for Studio Creator Analytics.

import React, { useState } from 'react';
import { ArrowUpRight, TrendingUp } from 'lucide-react';
import type { CreatorDailyPoint, CreatorGameAnalytics } from '../../api/platformM30';

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

export const StudioRevenueChart: React.FC<{
  series: CreatorDailyPoint[];
  sharePercent: number;
}> = ({ series, sharePercent }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = series.find(point => point.date === picked);
  const maxVal = Math.max(10, ...series.map((d) => d.grossCoins));
  const active = hoverIdx !== null ? series[hoverIdx] : selected ?? series[series.length - 1];

  return (
    <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-studio-accent" />
          <div>
            <h3 className="text-xs font-bold text-studio-text">14-Day Revenue Trend</h3>
            <p className="text-[11px] text-studio-muted">Gross Mochi Coins &amp; net creator payout ({sharePercent}%)</p>
          </div>
        </div>
        {active && (
          <div className="text-end font-mono text-[11px]">
            <span className="text-studio-muted me-2">{active.date}</span>
            <span className="text-studio-accent font-bold">{active.creatorPayout.toLocaleString()} MC net</span>
            <span className="text-studio-muted ms-2">({active.salesCount} sales)</span>
          </div>
        )}
      </div>

      <div className="studio-revenue flex items-end gap-1.5 pt-2 overflow-x-auto" role="group" aria-label="14 day creator revenue chart">
        {series.map((point, idx) => {
          const pct = Math.max(4, Math.round((point.grossCoins / maxVal) * 100));
          const netPct = Math.max(point.creatorPayout > 0 ? 4 : 0, Math.round((point.creatorPayout / maxVal) * 100));
          const isHover = hoverIdx === idx;
          return (
            <button
              type="button"
              key={point.date}
              aria-label={`${point.date} · ${point.grossCoins} MC / ${point.creatorPayout} MC`}
              aria-pressed={active?.date === point.date}
              onClick={() => setPicked(point.date)}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx(null)}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 min-w-9 h-36 flex flex-col justify-end items-center gap-1 cursor-pointer"
            >
              <span className="w-full h-28 rounded-t-md bg-studio-bg/70 relative overflow-hidden flex items-end">
                <span
                  style={{ height: `${point.grossCoins > 0 ? pct : 3}%` }}
                  className={`w-full rounded-t-md studio-revenue-bar ${
                    point.grossCoins > 0
                      ? isHover ? 'bg-studio-accent' : 'bg-studio-accent/55'
                      : 'bg-studio-border/60'
                  }`}
                />
                {netPct > 0 && (
                  <span
                    style={{ height: `${netPct}%` }}
                    className="absolute inset-x-0 bottom-0 bg-studio-accent rounded-t-md pointer-events-none"
                  />
                )}
              </span>
              <span className="h-3.5 leading-[14px] text-[9px] font-mono text-studio-muted">
                {idx % 2 === 0 || idx === series.length - 1 ? point.date.slice(5) : '\u00A0'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const StudioGamesBreakdownTable: React.FC<{
  games: CreatorGameAnalytics[];
  onManageProducts: (gameId: string) => void;
}> = ({ games, onManageProducts }) => (
  <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-3">
    <div className="flex items-center justify-between">
      <h3 className="text-xs font-bold uppercase tracking-wider text-studio-muted">Published Experiences Performance</h3>
      <span className="text-[11px] text-studio-muted">{games.length} total</span>
    </div>
    {games.length === 0 ? (
      <p className="text-xs text-studio-muted py-4 text-center">No published experiences yet. Publish a world to start tracking plays and revenue.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-start border-collapse">
          <thead>
            <tr className="border-b border-studio-border text-[11px] text-studio-muted">
              <th className="py-2 pe-3 font-semibold text-start">Experience</th>
              <th className="py-2 px-2 font-semibold text-end">Plays</th>
              <th className="py-2 px-2 font-semibold text-end">Sessions</th>
              <th className="py-2 px-2 font-semibold text-end">Avg Time</th>
              <th className="py-2 px-2 font-semibold text-end">FPS</th>
              <th className="py-2 px-2 font-semibold text-end">Sales</th>
              <th className="py-2 px-2 font-semibold text-end">Net MC</th>
              <th className="py-2 ps-2 font-semibold text-end">Store</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-studio-border/60">
            {games.map((g) => (
              <tr key={g.gameId} className="hover:bg-studio-card/50">
                <td className="py-2.5 pe-3">
                  <div className="font-semibold text-studio-text truncate max-w-[200px]">{g.title}</div>
                  <div className="text-[10px] font-mono text-studio-muted">{g.slug}</div>
                </td>
                <td className="py-2.5 px-2 text-end font-mono">{g.playCount.toLocaleString()}</td>
                <td className="py-2.5 px-2 text-end font-mono">{g.sessions.toLocaleString()}</td>
                <td className="py-2.5 px-2 text-end font-mono">{formatDuration(g.avgSessionSeconds)}</td>
                <td className="py-2.5 px-2 text-end font-mono">{g.avgFps > 0 ? g.avgFps : '--'}</td>
                <td className="py-2.5 px-2 text-end font-mono">{g.salesCount}</td>
                <td className="py-2.5 px-2 text-end font-mono font-bold text-studio-accent">{g.creatorPayout.toLocaleString()}</td>
                <td className="py-2.5 ps-2 text-end">
                  <button
                    type="button"
                    onClick={() => onManageProducts(g.gameId)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-studio-bg border border-studio-border text-[11px] font-medium text-studio-text hover:border-studio-accent"
                  >
                    <span>Items ({g.productCount})</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);
