// Mochi Game Client Home Lobby: full-bleed interactive game selector with zero duplicate rows or technical jargon.

import React, { useMemo, useState } from 'react';
import { Compass, Flame, Palette, Play, Plus, Users, Wrench } from 'lucide-react';
import { GameCard3D } from './home/GameCard3D';
import {
  deduplicateGames,
  formatCompactCount,
  getCategoryLabel,
  inferWorldCategory,
  resolveGameThumbnail,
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
  onNavigateTab?: (tab: MochiNavTab) => void;
}

const HOME_FILTERS: WorldCategory[] = ['All', 'Parkour', 'Tycoon', 'Arena'];

export const DashboardHome: React.FC<DashboardHomeProps> = ({ games, onPlayGame, onInspectGame, onNavigateTab }) => {
  const { t } = useI18n();
  const socialFriends = useSocialStore((state) => state.friends);
  const [selectedCategory, setSelectedCategory] = useState<WorldCategory>('All');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const uniqueGames = useMemo(
    () => [...deduplicateGames(games)].sort((a, b) => b.playCount - a.playCount),
    [games]
  );

  const visibleGames = useMemo(() => {
    if (selectedCategory === 'All') return uniqueGames;
    return uniqueGames.filter((game) => inferWorldCategory(game) === selectedCategory);
  }, [uniqueGames, selectedCategory]);

  const activeHero = useMemo(() => {
    if (hoveredId) {
      const hovered = uniqueGames.find((g) => g.id === hoveredId);
      if (hovered) return hovered;
    }
    return visibleGames[0] ?? uniqueGames[0] ?? null;
  }, [hoveredId, uniqueGames, visibleGames]);

  const onlineFriends = useMemo(
    () => socialFriends.filter((f) => f.presence !== 'offline'),
    [socialFriends]
  );

  const genreLabelFor = (game: GameSummary) => getCategoryLabel(inferWorldCategory(game), t.pages);

  return (
    <div className="mochi-game-lobby mochi-ambient-mesh">
      {/* Interactive Full-Bleed Featured World Stage */}
      {activeHero && (
        <section className="relative overflow-hidden rounded-3xl border border-[color:var(--mochi-border-light)] bg-[#0a0d14] min-h-[195px] sm:min-h-[220px] flex items-end shadow-2xl">
          <img
            src={resolveGameThumbnail(activeHero, 0)}
            alt={activeHero.title}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-500 scale-[1.02]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(96deg, rgba(6,9,15,0.94) 0%, rgba(6,9,15,0.74) 48%, rgba(6,9,15,0.22) 100%), linear-gradient(0deg, rgba(6,9,15,0.92) 0%, rgba(6,9,15,0.12) 65%)'
            }}
          />

          <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[11px] font-bold text-amber-200">
                  <Flame className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>{t.pages.featuredSpotlight}</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-bold text-slate-100">
                  {genreLabelFor(activeHero)}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                  <span>
                    {formatCompactCount(activeHero.playCount)} {t.catalog.plays}
                  </span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight">
                {activeHero.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200/90 max-w-xl line-clamp-2">
                {activeHero.description || t.catalog.defaultDesc}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                <button
                  type="button"
                  onClick={() => onPlayGame(activeHero)}
                  className="mochi-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>{t.catalog.playNow}</span>
                </button>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('studio')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/15 backdrop-blur-md transition-colors"
                  >
                    <Wrench className="w-4 h-4" aria-hidden="true" />
                    <span>{t.nav.create}</span>
                  </button>
                )}

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('themes')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 text-xs font-bold border border-white/15 backdrop-blur-md transition-colors"
                  >
                    <Palette className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" />
                    <span>{t.pages.themeStoreNav}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sleek Single Control Strip: Genre Filters + Compact Online Friends Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.catalog.title}>
          {HOME_FILTERS.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
                  isActive
                    ? 'mochi-btn-primary border-transparent'
                    : 'bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] border-[color:var(--mochi-border)]'
                }`}
              >
                {getCategoryLabel(cat, t.pages)}
              </button>
            );
          })}
          <span className="px-2.5 py-1 rounded-full bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] text-[11px] font-semibold text-[color:var(--mochi-text-muted)] tabular-nums">
            {visibleGames.length} {t.pages.worldsCountSuffix}
          </span>
        </div>

        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab('friends')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] text-xs font-semibold text-[color:var(--mochi-text)] transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-[color:var(--mochi-blue)]" aria-hidden="true" />
            <span>{t.nav.friends}</span>
            {onlineFriends.length > 0 ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                {onlineFriends.length}
              </span>
            ) : (
              <Plus className="w-3.5 h-3.5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Unified Full-Width Game Selector Grid (Zero Duplicate Cards) */}
      {visibleGames.length === 0 ? (
        <section className="mochi-empty py-12 space-y-3">
          <div className="mochi-icon-badge mx-auto">
            <Compass className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-[color:var(--mochi-text)]">{t.pages.noWorldsFound}</p>
          {selectedCategory !== 'All' && (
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
              isSelected={activeHero?.id === game.id}
              onHover={(g) => setHoveredId(g.id)}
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
