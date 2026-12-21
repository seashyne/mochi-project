// Creator Analytics & Monetization Dashboard for Studio Editor and Studio Hub:
// live sessions/FPS/playtime/crashes, 14-day revenue trend, GamePass/DevProduct CRUD, and DevEx payouts.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, BarChart3, Clock, Coins, CreditCard,
  Package, RefreshCw, Users
} from 'lucide-react';
import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';
import { billingApi, type CreatorAnalyticsDashboard } from '../../api/platformM30';
import { fetchGameTelemetrySummary, type GameTelemetrySummary } from '../../api/telemetry';
import { paymentsApi, type PayoutRequest } from '../../api/payments';
import { formatDuration, StudioGamesBreakdownTable, StudioRevenueChart } from './StudioAnalyticsChart';
import { StudioSalesAndPayoutsTab } from './StudioPayoutsSection';
import { StudioMonetizationProducts, type ManagedGameOption } from './StudioMonetizationProducts';

export type StudioAnalyticsTab = 'overview' | 'products' | 'payouts';

export interface StudioAnalyticsPanelProps {
  gameId?: string | null;
  gameSlug?: string | null;
  gameTitle?: string | null;
  token: string | null;
  initialTab?: StudioAnalyticsTab;
  onOpenPublish?: () => void;
  onRequireAuth?: () => void;
}

export const StudioAnalyticsPanel: React.FC<StudioAnalyticsPanelProps> = ({
  gameId, gameSlug, gameTitle, token, initialTab = 'overview', onOpenPublish, onRequireAuth
}) => {
  const copy = useOptionalI18n()?.t.studio ?? enStudio;
  const [tab, setTab] = useState<StudioAnalyticsTab>(initialTab);
  const [analytics, setAnalytics] = useState<CreatorAnalyticsDashboard | null>(null);
  const [singleTelemetry, setSingleTelemetry] = useState<GameTelemetrySummary | null>(null);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(gameId ?? gameSlug ?? null);
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const targetKey = gameId || gameSlug || null;
      const [analyticsRes, telRes, payoutsRes] = await Promise.all([
        token ? billingApi.getCreatorAnalytics(token, 14).catch(() => null) : Promise.resolve(null),
        targetKey ? fetchGameTelemetrySummary(targetKey).catch(() => null) : Promise.resolve(null),
        token ? paymentsApi.listMyPayouts(token).catch(() => []) : Promise.resolve([])
      ]);
      if (analyticsRes?.analytics) setAnalytics(analyticsRes.analytics);
      if (telRes) setSingleTelemetry(telRes);
      if (Array.isArray(payoutsRes)) setPayouts(payoutsRes);
    } finally {
      setLoading(false);
    }
  }, [gameId, gameSlug, token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const managedGames = useMemo<ManagedGameOption[]>(() => {
    const list: ManagedGameOption[] = (analytics?.games ?? []).map((g) => ({
      gameId: g.gameId, slug: g.slug, title: g.title
    }));
    const currentId = gameId || null;
    if (currentId && !list.some((g) => g.gameId === currentId || (gameSlug && g.slug === gameSlug))) {
      list.unshift({ gameId: currentId, slug: gameSlug || currentId, title: gameTitle || currentId });
    }
    return list;
  }, [analytics?.games, gameId, gameSlug, gameTitle]);

  useEffect(() => {
    if (!selectedGameId && managedGames.length > 0) {
      setSelectedGameId(managedGames[0].gameId);
    }
  }, [managedGames, selectedGameId]);

  const sharePct = analytics?.creatorSharePercent ?? 85;
  const totals = analytics?.totals;
  const sessions = totals?.totalSessions || singleTelemetry?.sessions || 0;
  const avgFps = totals?.avgFps || Math.round(singleTelemetry?.fpsAverage ?? 0);
  const avgSec = totals?.avgSessionSeconds || Math.round(singleTelemetry?.avgSessionSeconds ?? 0);
  const crashes = totals?.totalCrashes ?? singleTelemetry?.crashes ?? 0;

  const tabs: Array<{ id: StudioAnalyticsTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Analytics Overview', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'products', label: 'GamePasses & Products', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'payouts', label: 'Sales & Payouts', icon: <CreditCard className="w-3.5 h-3.5" /> }
  ];

  return (
    <div data-testid="studio-analytics-panel" className="studio-analytics min-w-0 flex-1 overflow-y-auto studio-scroll p-6 bg-studio-bg text-studio-text space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-studio-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-studio-accent/15 border border-studio-accent/35 text-studio-accent flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-studio-text">Creator Analytics &amp; Monetization</h2>
            <p className="text-xs text-studio-muted">
              Live plays, telemetry, GamePasses/DevProducts, and {sharePct}% creator Mochi Coins revenue
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!token && onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-3 py-1.5 rounded-lg bg-studio-accent text-studio-on-accent text-xs font-bold"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-studio-panel border border-studio-border text-xs font-medium text-studio-muted hover:text-studio-text disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-studio-panel border border-studio-border w-fit">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`analytics-tab-${item.id}`}
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-studio-transform duration-fast ${
              tab === item.id
                ? 'bg-studio-accent text-studio-on-accent shadow-sm'
                : 'text-studio-muted hover:text-studio-text'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="studio-metrics grid gap-3">
            <div className="p-3.5 rounded-xl bg-studio-panel border border-studio-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Coins className="w-3.5 h-3.5 text-studio-accent" /> {copy.earnedCoins} ({sharePct}%)</div>
              <p className="text-lg font-extrabold font-mono text-studio-accent">{(totals?.totalCreatorPayout ?? 0).toLocaleString()} MC</p>
              <p className="text-[10px] text-studio-muted">{totals?.totalSales ?? 0} total sales</p>
            </div>
            <div className="p-3.5 rounded-xl bg-studio-panel border border-studio-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Users className="w-3.5 h-3.5 text-studio-info" /> Total Plays</div>
              <p className="text-lg font-extrabold font-mono">{(totals?.totalPlays ?? 0).toLocaleString()}</p>
              <p className="text-[10px] text-studio-muted">{sessions.toLocaleString()} tracked sessions</p>
            </div>
            <div className="p-3.5 rounded-xl bg-studio-panel border border-studio-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Clock className="w-3.5 h-3.5 text-studio-accent" /> Avg Playtime</div>
              <p className="text-lg font-extrabold font-mono">{formatDuration(avgSec)}</p>
              <p className="text-[10px] text-studio-muted">per session</p>
            </div>
            <div className="p-3.5 rounded-xl bg-studio-panel border border-studio-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><Activity className="w-3.5 h-3.5 text-studio-success" /> Avg FPS</div>
              <p className="text-lg font-extrabold font-mono">{avgFps > 0 ? avgFps : '--'}</p>
              <p className="text-[10px] text-studio-muted">live client reports</p>
            </div>
            <div className="p-3.5 rounded-xl bg-studio-panel border border-studio-border space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-studio-muted"><AlertTriangle className="w-3.5 h-3.5 text-studio-danger" /> Script Crashes</div>
              <p className="text-lg font-extrabold font-mono">{crashes}</p>
              <p className="text-[10px] text-studio-muted">{totals?.publishedGames ?? 0} live worlds</p>
            </div>
          </div>

          <StudioRevenueChart series={analytics?.dailySeries ?? []} sharePercent={sharePct} />

          <StudioGamesBreakdownTable
            games={analytics?.games ?? []}
            onManageProducts={(gid) => {
              setSelectedGameId(gid);
              setTab('products');
            }}
          />
        </div>
      )}

      {tab === 'products' && (
        <StudioMonetizationProducts
          games={managedGames}
          selectedGameId={selectedGameId}
          onSelectGame={setSelectedGameId}
          token={token}
          creatorSharePercent={sharePct}
          onProductsChanged={() => void loadAll()}
          onOpenPublish={onOpenPublish}
        />
      )}

      {tab === 'payouts' && (
        <StudioSalesAndPayoutsTab
          analytics={analytics}
          recentSales={analytics?.recentSales ?? []}
          payouts={payouts}
          token={token}
          onPayoutCreated={(req) => {
            setPayouts((prev) => [req, ...prev]);
            void loadAll();
          }}
        />
      )}
    </div>
  );
};
