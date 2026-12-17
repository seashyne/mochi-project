// Dedicated Game Detail Hub (/games/:id): Hero banner, Like/Dislike/Favorite,
// Creator badge, About + Version History, and Live Server Shards Browser.

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Clock,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Server,
  ShoppingBag,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  User,
  Users
} from 'lucide-react';
import { GamePassesSection } from './GamePassesSection';
import { GameLeaderboardSection } from './GameLeaderboardSection';
import { PrivateServersSection } from './PrivateServersSection';
import {
  gamesApi,
  type GameEngagementResponse,
  type GameServerShard
} from '../../api/games';
import type { GameSummary, GameVersion } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { formatCompactCount, getCategoryLabel, inferWorldCategory, GameCoverEmpty } from '../home/gameThumbHelpers';

export interface GameDetailPageProps {
  game: GameSummary;
  onBack: () => void;
  onPlayGame: (game: GameSummary, shard?: number, accessCode?: string) => void;
  onOpenCreator?: (creatorName: string) => void;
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
  const [tab, setTab] = useState<'about' | 'servers' | 'store' | 'leaderboard'>('about');
  const [versions, setVersions] = useState<GameVersion[]>([]);
  const [engagement, setEngagement] = useState<GameEngagementResponse>({
    gameId: game.id,
    likesCount: 0,
    dislikesCount: 0,
    favoritesCount: 0,
    userVote: 0,
    isFavorite: false
  });
  const [servers, setServers] = useState<GameServerShard[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);

  const loadServers = useCallback(async () => {
    setLoadingServers(true);
    try {
      const list = await gamesApi.listServers(game.id);
      setServers(list);
    } catch {
      setServers([]);
    } finally {
      setLoadingServers(false);
    }
  }, [game.id]);

  useEffect(() => {
    let active = true;
    void gamesApi.get(game.id).then((res) => {
      if (active && Array.isArray(res?.versions)) setVersions(res.versions);
    }).catch(() => {});
    void gamesApi.getEngagement(game.id, token).then((res) => {
      if (active && res) setEngagement(res);
    }).catch(() => {});
    void loadServers();
    return () => { active = false; };
  }, [game.id, token, loadServers]);

  const handleVote = async (target: 1 | -1) => {
    if (!token) { onRequireAuth?.(); return; }
    const next = engagement.userVote === target ? 0 : target;
    try {
      const updated = await gamesApi.vote(game.id, next, token);
      setEngagement(updated);
    } catch { /* ignore */ }
  };

  const handleFavorite = async () => {
    if (!token) { onRequireAuth?.(); return; }
    try {
      const updated = await gamesApi.favorite(game.id, !engagement.isFavorite, token);
      setEngagement(updated);
    } catch { /* ignore */ }
  };

  const genreLabel = getCategoryLabel(inferWorldCategory(game), p);
  const creatorLabel = game.groupName ? `${game.groupName} (${game.creatorName || 'Mochi'})` : (game.creatorName || 'Mochi');

  return (
    <div className="mochi-page max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="mochi-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{p.gameDetailsBackCatalog}</span>
        </button>
        <span className="mochi-chip text-xs font-semibold">{genreLabel}</span>
      </div>

      {/* Hero Stage */}
      <section className="mochi-glass-panel rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] border border-[color:var(--mochi-border-light)] shadow-xl">
        <div className="relative min-h-[220px] sm:min-h-[280px] bg-tone-panel">
          {game.thumbnailUrl ? <img src={game.thumbnailUrl} alt={game.title} fetchPriority="high" decoding="async" className="w-full h-full object-cover" /> : <GameCoverEmpty className="min-h-[220px] sm:min-h-[280px]" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute bottom-3 start-4 flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {formatCompactCount(game.playCount)} {t.catalog.plays}
            </span>
          </div>
        </div>

        <div className="p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[color:var(--mochi-text)] tracking-tight">
              {game.title}
            </h1>
            <button
              type="button"
              onClick={() => game.creatorName && onOpenCreator?.(game.creatorName)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--mochi-blue)] hover:underline"
            >
              <User className="w-3.5 h-3.5" />
              <span>{creatorLabel}</span>
            </button>
            <p className="text-sm text-[color:var(--mochi-text-sub)] leading-relaxed line-clamp-4">
              {game.description || t.catalog.defaultDesc}
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onPlayGame(game)}
              className="w-full mochi-btn-primary inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl text-sm font-extrabold shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.catalog.playNow}</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleVote(1)}
                aria-pressed={engagement.userVote === 1}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement.userVote === 1
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{engagement.likesCount}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleVote(-1)}
                aria-pressed={engagement.userVote === -1}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement.userVote === -1
                    ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>{engagement.dislikesCount}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleFavorite()}
                aria-pressed={engagement.isFavorite}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  engagement.isFavorite
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                    : 'mochi-btn-secondary'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{engagement.favoritesCount}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* About / Servers Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--mochi-border)] pb-2">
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
          <span>{p.gameDetailsServers} ({servers.length})</span>
        </button>
      </div>

      {tab === 'about' && (
        <div className="mochi-card-soft space-y-4">
          <p className="text-sm text-[color:var(--mochi-text)] whitespace-pre-wrap">
            {game.description || t.catalog.defaultDesc}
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

      {tab === 'store' && <GamePassesSection game={game} onRequireAuth={onRequireAuth} />}
      {tab === 'leaderboard' && <GameLeaderboardSection gameId={game.id} />}
      {tab === 'servers' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button type="button" onClick={() => void loadServers()} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold">
              {loadingServers ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{p.gameDetailsRefreshServers}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {servers.map((srv) => (
              <div key={srv.roomId} className="mochi-card-soft flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-[color:var(--mochi-text)]">Server #{srv.shard}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-mono text-[11px] font-bold">
                      {srv.activePlayers} / {srv.capacity} {p.gameDetailsPlayersOnline}
                    </span>
                  </div>
                  {srv.players.length > 0 && (
                    <p className="text-[11px] text-[color:var(--mochi-text-sub)] truncate">
                      {srv.players.map((pl) => pl.username).join(', ')}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => onPlayGame(game, srv.shard)} className="mochi-btn-primary px-4 py-2 rounded-xl text-xs font-bold shrink-0">
                  {p.gameDetailsJoinServer}
                </button>
              </div>
            ))}
          </div>
          <PrivateServersSection game={game} onJoinPrivateServer={(g, code) => onPlayGame(g, undefined, code)} onRequireAuth={onRequireAuth} />
        </div>
      )}
    </div>
  );
};

export default GameDetailPage;
