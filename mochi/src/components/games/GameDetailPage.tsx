// Dedicated Game Detail Hub (/games/:id): Hero banner, Like/Dislike/Favorite,
// Creator badge, About + Version History, and Live Server Shards Browser.

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Bookmark, ChevronRight, Clock, Layers, Loader2, Play,
  Server, ShoppingBag, ThumbsDown, ThumbsUp, Trophy, User
} from 'lucide-react';
import { PlayerTotal, usePublicServers } from './PlayingNow';
import { GamePassesSection } from './GamePassesSection';
import { GameLeaderboardSection } from './GameLeaderboardSection';
import { GameServersSection } from './GameServersSection';
import { GameDetailHeroMedia } from './GameDetailHeroMedia';
import {
  gamesApi,
  type GameEngagementResponse
} from '../../api/games';
import type { GameSummary, GameVersion } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { GameProfileStats } from './GameProfileStats';

export interface GameDetailPageProps {
  game: GameSummary | string;
  onBack: () => void;
  onPlayGame: (game: GameSummary, shard?: number, accessCode?: string) => void;
  onOpenCreator?: (identifier: string) => void;
  onRequireAuth?: () => void;
}

export const GameDetailPage: React.FC<GameDetailPageProps> = ({
  game,
  onBack,
  onPlayGame,
  onOpenCreator,
  onRequireAuth
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((s) => s.token);
  const id = typeof game === 'string' ? game : game.id;
  const initial = typeof game === 'string' ? null : game;
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'about' | 'servers' | 'store' | 'leaderboard'>('about');
  const [detailGame, setDetailGame] = useState<GameSummary | null>(null);
  const [versions, setVersions] = useState<GameVersion[]>([]);
  const [engagement, setEngagement] = useState<GameEngagementResponse | null>(null);
  const population = usePublicServers(id);
  const { servers, activePlayers } = population;

  useEffect(() => {
    let active = true;
    setFailed(false);
    void gamesApi.get(id, token).then((res) => {
      if (!active) return;
      if (res?.game?.status === 'published') setDetailGame({ ...initial, ...res.game });
      else setFailed(true);
      if (Array.isArray(res?.versions)) setVersions(res.versions.filter(v => v.status === 'published'));
    }).catch(() => { if (active) setFailed(true); });
    void gamesApi.getEngagement(id, token).then((res) => {
      if (active && res) setEngagement(res);
    }).catch(() => {});
    return () => { active = false; };
  }, [id, token, attempt]);

  const resolvedGame = detailGame ?? initial;
  if (failed || !resolvedGame) {
    return (
      <div className="mochi-page">
        <button className="mochi-btn-secondary p-3" type="button" onClick={onBack}>{p.gameDetailsBackCatalog}</button>
        {failed ? (
          <div role="alert" className="flex items-center gap-4">
            {p.gameProfileUnavailable}
            <button type="button" className="mochi-btn-secondary p-3" onClick={() => setAttempt(n => n + 1)}>{p.retry}</button>
          </div>
        ) : <Loader2 className="w-6 h-6 animate-spin" />}
      </div>
    );
  }

  const handleVote = async (target: 1 | -1) => {
    if (!token) { onRequireAuth?.(); return; }
    const next = engagement?.userVote === target ? 0 : target;
    try {
      const updated = await gamesApi.vote(resolvedGame.id, next, token);
      setEngagement(updated);
    } catch { /* ignore */ }
  };

  const handleFavorite = async () => {
    if (!token) { onRequireAuth?.(); return; }
    try {
      const updated = await gamesApi.favorite(resolvedGame.id, !engagement?.isFavorite, token);
      setEngagement(updated);
    } catch { /* ignore */ }
  };

  const showServers = () => {
    setTab('servers');
    requestAnimationFrame(() => document.getElementById('game-profile-tabs')?.scrollIntoView({ block: 'start' }));
  };
  const creatorLabel = resolvedGame.groupName ? `${resolvedGame.groupName} (${resolvedGame.creatorName || resolvedGame.creatorId})` : (resolvedGame.creatorName || resolvedGame.creatorId);

  return (
    <div className="mochi-game-profile mochi-page max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="mochi-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{p.gameDetailsBackCatalog}</span>
        </button>
        {resolvedGame.genre && resolvedGame.genre !== 'All Genres' && <span className="mochi-chip text-xs font-semibold">{resolvedGame.genre}</span>}
      </div>

      {/* Hero Stage */}
      <section className="mochi-profile-stage">
        <GameDetailHeroMedia
          title={resolvedGame.title}
          thumbnailUrl={resolvedGame.thumbnailUrl}
          previewVideoUrl={resolvedGame.previewVideoUrl}
          videoTabLabel={t.studio.publishMediaTabVideo}
          coverTabLabel={t.studio.publishMediaTabCover}
        />

        <div className="min-w-0 p-5 sm:p-6 flex flex-col justify-center gap-5">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[color:var(--mochi-text)] tracking-tight">
              {resolvedGame.title}
            </h1>
            <button
              type="button"
              onClick={() => onOpenCreator?.(resolvedGame.creatorId)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--mochi-blue)] hover:underline"
            >
              <User className="w-4 h-4 shrink-0" />
              <span>{creatorLabel}</span>
            </button>
          </div>

          <div className="space-y-3">
            <button type="button" className="mochi-live-link" onClick={showServers}>
              <PlayerTotal count={activePlayers} />
              <span className="inline-flex items-center gap-1">{p.gameDetailsServers}<ChevronRight className="w-4 h-4" /></span>
            </button>
            <button
              type="button"
              onClick={() => onPlayGame(resolvedGame)}
              className="w-full mochi-btn-primary inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl text-sm font-extrabold shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.catalog.playNow}</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-label={p.gameDetailsLike} onClick={() => void handleVote(1)}
                aria-pressed={engagement?.userVote === 1}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement?.userVote === 1
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{engagement?.likesCount ?? '—'}</span>
              </button>

              <button
                type="button"
                aria-label={p.gameDetailsDislike} onClick={() => void handleVote(-1)}
                aria-pressed={engagement?.userVote === -1}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement?.userVote === -1
                    ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>{engagement?.dislikesCount ?? '—'}</span>
              </button>

              <button
                type="button"
                aria-label={p.gameDetailsFavorite} onClick={() => void handleFavorite()}
                aria-pressed={Boolean(engagement?.isFavorite)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement?.isFavorite
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{engagement?.favoritesCount ?? '—'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <GameProfileStats game={resolvedGame} />

      {/* About / Servers Switcher */}
      <div id="game-profile-tabs" className="flex flex-wrap items-center gap-2 border-b border-[color:var(--mochi-border)] pb-2">
        <button type="button" onClick={() => setTab('about')} data-active={tab === 'about'} className="mochi-tab inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" />
          <span>{p.gameDetailsAbout}</span>
        </button>
        <button type="button" onClick={() => setTab('store')} data-active={tab === 'store'} className="mochi-tab inline-flex items-center gap-1.5">
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>{p.gameDetailsStore}</span>
        </button>
        <button type="button" onClick={() => setTab('leaderboard')} data-active={tab === 'leaderboard'} className="mochi-tab inline-flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5" />
          <span>{p.gameDetailsLeaderboard}</span>
        </button>
        <button type="button" onClick={() => setTab('servers')} data-active={tab === 'servers'} className="mochi-tab inline-flex items-center gap-1.5">
          <Server className="w-3.5 h-3.5" />
          <span>{p.gameDetailsServers} ({activePlayers === null ? '—' : servers.length})</span>
        </button>
      </div>

      {tab === 'about' && (
        <div className="mochi-card-soft space-y-4">
          <p className="text-sm text-[color:var(--mochi-text)] whitespace-pre-wrap">
            {resolvedGame.description || '—'}
          </p>
          {versions.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-[color:var(--mochi-border)]">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
                {p.gameDetailsVersions}
              </h2>
              <div className="space-y-2">
                {versions.slice(0, 6).map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--mochi-surface-2)] text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[color:var(--mochi-text)]">v{v.versionNumber}</span>
                      {v.changelog && <p className="text-[color:var(--mochi-text-sub)] truncate">{v.changelog}</p>}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[color:var(--mochi-text-muted)] shrink-0">
                      <Clock className="w-3 h-3" />
                      {v.publishedAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'store' && <GamePassesSection game={resolvedGame} onRequireAuth={onRequireAuth} />}
      {tab === 'leaderboard' && <GameLeaderboardSection gameId={resolvedGame.id} />}
      {tab === 'servers' && (
        <GameServersSection
          game={resolvedGame} population={population} onPlayGame={onPlayGame}
          onOpenCreator={onOpenCreator} onRequireAuth={onRequireAuth}
        />
      )}
    </div>
  );
};

export default GameDetailPage;
