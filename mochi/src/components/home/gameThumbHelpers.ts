// Shared game card helpers: cover art resolution, category matching, and compact player telemetry

import { GameSummary } from '../../api/types';
import type { PagesTranslations } from '../../i18n/pagesTypes';

// Re-exported so cover consumers keep a single import from the home helpers module.
export { GameCoverEmpty } from './GameCoverEmpty';

export type WorldCategory = 'All' | 'Featured' | 'Parkour' | 'Tycoon' | 'Arena';
export type CoreWorldCategory = Exclude<WorldCategory, 'All' | 'Featured'>;

export function inferWorldCategory(game: GameSummary): CoreWorldCategory {
  const haystack = `${game.genre || ''} ${game.slug} ${game.title} ${game.description || ''}`.toLowerCase();
  if (haystack.includes('obby') || haystack.includes('parkour')) return 'Parkour';
  if (haystack.includes('tycoon') || haystack.includes('star') || haystack.includes('station')) return 'Tycoon';
  return 'Arena';
}

/** Only creator-supplied cover art is shown; no stock artwork is substituted. */
export function resolveGameThumbnail(game: GameSummary): string | null {
  return game.thumbnailUrl || null;
}

export function formatCompactCount(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(count);
}

export function getCategoryLabel(category: WorldCategory, pages: PagesTranslations): string {
  switch (category) {
    case 'Featured':
      return pages.categoryFeatured;
    case 'Parkour':
      return pages.categoryParkour;
    case 'Tycoon':
      return pages.categoryTycoon;
    case 'Arena':
      return pages.categoryArena;
    case 'All':
    default:
      return pages.categoryAll;
  }
}

/** Removes duplicate worlds by id, slug, or identical normalized title, keeping the highest playCount entry. */
export function deduplicateGames(games: GameSummary[]): GameSummary[] {
  const byTitle = new Map<string, GameSummary>();
  const seenIds = new Set<string>();
  for (const game of games) {
    if (!game || seenIds.has(game.id)) continue;
    seenIds.add(game.id);
    const key = (game.title || game.slug || game.id).trim().toLowerCase();
    const existing = byTitle.get(key);
    if (!existing || game.playCount > existing.playCount) {
      byTitle.set(key, game);
    }
  }
  return Array.from(byTitle.values());
}
