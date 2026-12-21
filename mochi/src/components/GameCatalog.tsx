// Mochi Published 3D Worlds Catalog Browser
// Localized category pills, Popular/Newest sorting, instant search with clear reset, and cover-art game cards

import React, { useEffect, useId, useMemo, useState } from 'react';
import { ArrowUpDown, Layers, Search, Sparkles, X } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { GameSummary } from '../api/types';
import { GameCard3D } from './home/GameCard3D';
import { deduplicateGames, getCategoryLabel, inferWorldCategory, type WorldCategory } from './home/gameThumbHelpers';

export interface GameCatalogProps {
  games: GameSummary[];
  onPlayGame: (game: GameSummary) => void;
  onInspectGame?: (game: GameSummary) => void;
  initialSearch?: string;
}

export type CatalogCategory = WorldCategory;
export type CatalogSortMode = 'popular' | 'newest';

const CATEGORIES: CatalogCategory[] = ['All', 'Featured', 'Parkour', 'Tycoon', 'Arena'];

function matchesCategory(game: GameSummary, category: CatalogCategory): boolean {
  if (category === 'All') return true;
  if (category === 'Featured') {
    return Boolean(game.isFeatured) || game.playCount >= 1000;
  }
  return inferWorldCategory(game) === category;
}

export const GameCatalog: React.FC<GameCatalogProps> = ({ games, onPlayGame, onInspectGame, initialSearch = '' }) => {
  const { t } = useI18n();
  const searchId = 'catalog-filter';
  const sortId = useId();
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<CatalogCategory>('All');
  const [sortMode, setSortMode] = useState<CatalogSortMode>('popular');

  useEffect(() => {
    setSearchQuery(initialSearch);
  }, [initialSearch]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = deduplicateGames(games).filter((game) => {
      if (!matchesCategory(game, selectedCategory)) return false;
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        (game.description && game.description.toLowerCase().includes(q)) ||
        game.creatorName?.toLowerCase().includes(q) ||
        game.groupName?.toLowerCase().includes(q) ||
        game.slug.toLowerCase().includes(q)
      );
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'popular') {
        return b.playCount - a.playCount;
      }
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });
  }, [games, searchQuery, selectedCategory, sortMode]);

  return (
    <section className="mochi-page portal-catalog">
      <div className="portal-filters space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="mochi-page-title font-extrabold text-[color:var(--mochi-text)] tracking-tight">
                {t.catalog.title}
              </h1>
              <span className="mochi-chip">{`${filteredGames.length} ${t.pages.worldsCountSuffix}`}</span>
            </div>
            <p className="text-xs sm:text-sm text-[color:var(--mochi-text-sub)] max-w-2xl">
              {t.catalog.subtitle}
            </p>
          </div>

          <div className="portal-catalog-search flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0 sm:min-w-56">
              <label htmlFor={searchId} className="sr-only">
                {t.catalog.searchPlaceholder}
              </label>
              <Search className="w-4 h-4 text-slate-500 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={searchId}
                type="search" aria-keyshortcuts="/"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.catalog.searchPlaceholder}
                className="mochi-input w-full ps-9 pe-8 py-2 rounded-xl text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.catalog.clearSearch}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5 rounded transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="relative inline-flex items-center">
              <label htmlFor={sortId} className="sr-only">
                {t.catalog.sortWorlds}
              </label>
              <ArrowUpDown className="w-3.5 h-3.5 text-tone-hud absolute start-3 pointer-events-none" />
              <select
                id={sortId}
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as CatalogSortMode)}
                aria-label={t.catalog.sortWorlds}
                className="mochi-input ps-8 pe-5 py-2 rounded-xl text-xs font-semibold cursor-pointer appearance-none"
              >
                <option value="popular" className="bg-tone-panel text-slate-900 dark:text-white">
                  {t.catalog.sortPopular}
                </option>
                <option value="newest" className="bg-tone-panel text-slate-900 dark:text-white">
                  {t.catalog.sortNewest}
                </option>
              </select>
            </div>
          </div>
        </div>

        <div
          className="mochi-pill-row portal-chips"
          role="group"
          aria-label={t.catalog.title}
        >
          {CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide transition-mochi-ui inline-flex items-center gap-1.5 border ${
                  isSelected
                    ? 'mochi-btn-primary border-transparent shadow-mochi-cyan'
                    : 'bg-[var(--mochi-surface)] hover:bg-[var(--mochi-card-hover)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] border-[color:var(--mochi-border)]'
                }`}
              >
                {category === 'Featured' && <Sparkles className="w-3 h-3" />}
                <span>{getCategoryLabel(category, t.pages)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredGames.length === 0 ? (
        <div className="mochi-glass-panel rounded-2xl p-12 text-center space-y-3">
          <Layers className="w-9 h-9 text-slate-500 mx-auto" />
          <div className="text-sm font-bold text-[color:var(--mochi-text)]" role="status">
            {games.length ? t.pages.noFilterResults : t.pages.noWorldsFound}
          </div>
          {games.length > 0 && <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="mochi-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold"
          >
            {t.pages.resetFilters}
          </button>}
        </div>
      ) : (
        <div className="mochi-discover-grid">
          {filteredGames.map((game, index) => {
            const genreLabel = game.genre && game.genre !== 'All Genres' ? game.genre : getCategoryLabel(inferWorldCategory(game), t.pages);
            return (
              <GameCard3D
                key={game.id}
                game={game}
                index={index}
                tag={genreLabel}
                onPlay={onPlayGame}
                onInspect={onInspectGame}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};

export default GameCatalog;
