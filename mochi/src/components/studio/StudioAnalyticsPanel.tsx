// M32 Creator Analytics Dashboard inside Studio: DAU/sessions, playtime, script crash errors, and Mochi Coins revenue.

import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, BarChart3, Coins } from 'lucide-react';
import { defaultApiClient } from '../../api/client';
import { billingApi, type CreatorRevenueSummary } from '../../api/platformM30';

export interface TelemetrySummary {
  totalSessions?: number;
  avgFps?: number;
  avgPlaytimeSec?: number;
  crashCount?: number;
}

export interface StudioAnalyticsPanelProps {
  gameId?: string | null;
  token: string | null;
}

export const StudioAnalyticsPanel: React.FC<StudioAnalyticsPanelProps> = ({ gameId, token }) => {
  const [telemetry, setTelemetry] = useState<TelemetrySummary>({});
  const [revenue, setRevenue] = useState<CreatorRevenueSummary | null>(null);

  useEffect(() => {
    let active = true;
    if (gameId) {
      void defaultApiClient
        .get<TelemetrySummary>(`/api/v1/telemetry/${encodeURIComponent(gameId)}/summary`)
        .then((res) => { if (active && res) setTelemetry(res); })
        .catch(() => {});
    }
    if (token) {
      void billingApi
        .getCreatorRevenue(token)
        .then((res) => { if (active && res?.summary) setRevenue(res.summary); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [gameId, token]);

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-studio-bg text-studio-text space-y-5">
      <div className="flex items-center gap-2 border-b border-studio-border pb-3">
        <BarChart3 className="w-5 h-5 text-studio-accent" />
        <div>
          <h2 className="text-sm font-bold">Creator Analytics & Revenue</h2>
          <p className="text-xs text-studio-muted">Live sessions, runtime script stability, and Mochi Coins net payout (70%)</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Activity className="w-3.5 h-3.5 text-studio-info" /> Sessions</div>
          <p className="text-xl font-extrabold font-mono">{telemetry.totalSessions ?? 0}</p>
        </div>
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><BarChart3 className="w-3.5 h-3.5 text-studio-success" /> Avg FPS</div>
          <p className="text-xl font-extrabold font-mono">{Math.round(telemetry.avgFps ?? 60)}</p>
        </div>
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><AlertTriangle className="w-3.5 h-3.5 text-studio-danger" /> Script Crashes</div>
          <p className="text-xl font-extrabold font-mono">{telemetry.crashCount ?? 0}</p>
        </div>
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Coins className="w-3.5 h-3.5 text-studio-accent" /> Earned MC</div>
          <p className="text-xl font-extrabold font-mono">{revenue?.totalCreatorPayout ?? 0} MC</p>
        </div>
      </div>

      {revenue && revenue.byGame.length > 0 && (
        <div className="p-4 rounded-xl bg-studio-panel border border-studio-border space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-studio-muted">Monetization Breakdown</h3>
          <div className="divide-y divide-studio-border text-xs">
            {revenue.byGame.map((g) => (
              <div key={g.gameId} className="py-2 flex items-center justify-between font-mono">
                <span>{g.gameId}</span>
                <span>{g.salesCount} sales · {g.creatorPayout} MC net</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
