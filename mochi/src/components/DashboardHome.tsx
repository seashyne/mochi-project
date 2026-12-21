// Mochi Game Client Home Lobby: Friends Online Carousel, focused Spotlight Hero,
// category filter bar, and full-width world discovery grid.

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, Flame, Info, Play, Ticket } from 'lucide-react';
import { PlayingNow } from './games/PlayingNow';
import { GameCard3D } from './home/GameCard3D';
import { HomeFriendsCarousel } from './home/HomeFriendsCarousel';
import { PartyJoinBar } from './home/PartyJoinBar';
import { partiesApi } from '../api/parties';
import { useAuthStore } from '../store/useAuthStore';
import {
  deduplicateGames,
  getCategoryLabel,
  inferWorldCategory,
  resolveGameThumbnail,
  GameCoverEmpty,
  type WorldCategory
} from './home/gameThumbHelpers';
import { useI18n } from '../i18n/context';
import { GameSummary } from '../api/types';
import { useSocialStore } from '../store/useSocialStore';
import type { MochiNavTab } from './MochiNavbar';

export interface DashboardHomeProps {
  games: GameSummary[];
  onPlayGame: (game: GameSummary) => void;
  onInspectGame?: (game: GameSummary) => void;
  onFollowFriend?: (gameId: string, shard?: number | null, accessCode?: string) => void;
  onNavigateTab?: (tab: MochiNavTab) => void;
}

const HOME_FILTERS: WorldCategory[] = ['All', 'Parkour', 'Tycoon', 'Arena'];

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  games,
  onPlayGame,
  onInspectGame,
  onFollowFriend,
  onNavigateTab
}) => {
  const { t } = useI18n();
  const token = useAuthStore((state) => state.token);
  const socialFriends = useSocialStore((state) => state.friends);
  const [selectedCategory, setSelectedCategory] = useState<WorldCategory>('All');
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const [partyCodeBanner, setPartyCodeBanner] = useState<string | null>(null);

  const inGameFriendsCount = useMemo(
    () => socialFriends.filter((f) => f.presence === 'in_game').length,
    [socialFriends]
  );

  const handleStartParty = async (game: GameSummary) => {
    if (!token || !onFollowFriend) {
      onPlayGame(game);
      return;
    }
    try {
      const party = await partiesApi.create(game.id, token);
      setPartyCodeBanner(party.code);
      try {
        await navigator.clipboard.writeText(party.code);
      } catch {
        // Ignore clipboard denial
      }
      onFollowFriend(party.gameId, party.shard);
    } catch {
      onPlayGame(game);
    }
  };

  const uniqueGames = useMemo(
    () => [...deduplicateGames(games)].sort((a, b) => b.playCount - a.playCount),
    [games]
  );

  const visibleGames = useMemo(() => {
    if (selectedCategory === 'All') return uniqueGames;
    return uniqueGames.filter((game) => inferWorldCategory(game) === selectedCategory);
  }, [uniqueGames, selectedCategory]);

  const slides = visibleGames.length ? visibleGames : uniqueGames;
  const current = Math.max(0, slides.findIndex(game => game.id === spotlightId));
  const activeHero = slides[current];
  const previous = slides[current - 1] ?? slides[slides.length - 1];
  const next = slides[current + 1] ?? slides[0];

  const heroCover = activeHero ? resolveGameThumbnail(activeHero) : null;
  const genreLabelFor = (game: GameSummary) => game.genre && game.genre !== 'All Genres' ? game.genre : getCategoryLabel(inferWorldCategory(game), t.pages);

  return (
    <div className="mochi-game-lobby mochi-ambient-mesh">
      {partyCodeBanner && (
        <div className="px-4 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-xs font-bold text-emerald-300 flex items-center gap-2">
          <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.pages.partyCode} · {partyCodeBanner}</span>
        </div>
      )}

      <div className="portal-highlights">
        {/* Focused Spotlight Hero Stage (Single Primary Play CTA) */}
        {activeHero && (
          <section className="portal-spotlight">
            {heroCover ? (
              <img
                src={heroCover}
                alt={activeHero.title}
                fetchPriority="high"
                decoding="async"
                className="absolute -z-10 inset-0 w-full h-full object-cover object-center transition-mochi-ui duration-slow scale-[1.02]"
              />
            ) : (
              <GameCoverEmpty title={activeHero.title} className="absolute inset-0 -z-10" />
            )}
            {slides.length > 1 && (
              <div className="portal-pager">
                <button type="button" aria-label={previous.title} onClick={() => setSpotlightId(previous.id)}>
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span className="tabular-nums">{current + 1} / {slides.length}</span>
                <button type="button" aria-label={next.title} onClick={() => setSpotlightId(next.id)}>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="portal-spotlight-body">
              <div className="space-y-3 max-w-2xl min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[11px] font-bold text-amber-200">
                    <Flame className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span>{t.pages.featuredSpotlight}</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-bold text-slate-100">
                    {genreLabelFor(activeHero)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300 tabular-nums">
                    <PlayingNow gameId={activeHero.id} />
                  </span>
                </div>

                <h1 aria-live="polite" className="font-extrabold text-white tracking-tight leading-tight break-words">
                  {onInspectGame ? (
                    <button type="button" className="text-start hover:underline line-clamp-2" onClick={() => onInspectGame(activeHero)}>
                      {activeHero.title}
                    </button>
                  ) : activeHero.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-200/90 max-w-xl line-clamp-2">
                  {activeHero.description || t.catalog.defaultDesc}
                </p>

                <div className="portal-play-actions">
                  <button
                    type="button"
                    onClick={() => onPlayGame(activeHero)}
                    className="mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2.5 rounded-xl text-sm font-extrabold"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>{t.catalog.playNow}</span>
                  </button>

                  {token && onFollowFriend && (
                    <button
                      type="button"
                      data-testid="hero-start-party-btn"
                      onClick={() => void handleStartParty(activeHero)}
                      className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-bold border border-emerald-400/35 backdrop-blur-md transition-colors"
                    >
                      <Ticket className="w-4 h-4" aria-hidden="true" />
                      <span>{t.pages.partyPlay}</span>
                    </button>
                  )}

                  {onInspectGame && (
                    <button
                      type="button"
                      onClick={() => onInspectGame(activeHero)}
                      className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/15 backdrop-blur-md transition-colors"
                    >
                      <Info className="w-4 h-4" aria-hidden="true" />
                      <span>{t.pages.gameDetailsBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {!activeHero && onNavigateTab && (
          <section className="portal-spotlight portal-starter">
            <img className="portal-explorer" src="/landing/explorer-wave.webp" width="888" height="948" alt="" />
            <div className="portal-spotlight-body">
              <h1 className="font-extrabold">{t.avatarEditor.title}</h1>
              <p>{t.pages.avatarPageHint}</p>
              <button type="button" className="mochi-btn-primary" onClick={() => onNavigateTab('avatar')}>
                {t.nav.avatar} <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
        <div className="portal-social">
          <HomeFriendsCarousel
            friends={socialFriends}
            onFollowFriend={onFollowFriend}
            onOpenFriends={onNavigateTab ? () => onNavigateTab('friends') : undefined}
          />

          {onFollowFriend && (
            <PartyJoinBar
              compact
              inGameFriendsCount={inGameFriendsCount}
              onJoinParty={(gameId, shard) => onFollowFriend(gameId, shard)}
            />
          )}
        </div>

      </div>

      {/* Clean Genre Filter Strip & Discovery Grid Header */}
      {uniqueGames.length > 0 && <div className="portal-grid-heading flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-extrabold text-[color:var(--mochi-text)]">
            {t.pages.homeRecommendedTitle}
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] text-[11px] font-semibold text-[color:var(--mochi-text-muted)] tabular-nums">
            {visibleGames.length} {t.pages.worldsCountSuffix}
          </span>
        </div>

        <div className="portal-chips flex gap-1.5" role="group" aria-label={t.catalog.title}>
          {HOME_FILTERS.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                onClick={() => { setSelectedCategory(cat); setSpotlightId(null); }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-mochi-ui border ${
                  isActive
                    ? 'mochi-btn-primary border-transparent'
                    : 'bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] border-[color:var(--mochi-border)]'
                }`}
              >
                {getCategoryLabel(cat, t.pages)}
              </button>
            );
          })}
        </div>
      </div>}

      {/* Unified Responsive Game Grid */}
      {visibleGames.length === 0 ? (
        <section className="mochi-empty py-12 space-y-3">
          <div className="mochi-icon-badge mx-auto">
            <Compass className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-[color:var(--mochi-text)]">{uniqueGames.length ? t.pages.noFilterResults : t.pages.noWorldsFound}</p>
          {uniqueGames.length > 0 && selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="mochi-btn-secondary px-4 py-2 rounded-xl text-xs font-bold"
            >
              {t.pages.resetFilters}
            </button>
          )}
        </section>
      ) : (
        <section aria-label={t.catalog.title} className="mochi-lobby-grid">
          {visibleGames.map((game, index) => (
            <GameCard3D
              key={game.id}
              game={game}
              index={index}
              tag={genreLabelFor(game)}
              onPlay={onPlayGame}
              onInspect={onInspectGame}
            />
          ))}
        </section>
      )}
    </div>
  );
};

export default DashboardHome;
