// Routing helpers for Mochi Game Detail Hub (/games/:id or /games/:slug)

import { sanitizeMapId } from './studioRouting';

export interface GameDetailRouteResult {
  isGameDetail: boolean;
  gameId: string | null;
}

export function parseGameDetailPathname(pathname: string): GameDetailRouteResult {
  const clean = pathname.trim().replace(/\/+$/, '') || '/';
  const match = clean.match(/^\/games\/([^/]+)$/);
  if (!match) return { isGameDetail: false, gameId: null };
  const id = sanitizeMapId(decodeURIComponent(match[1]));
  return id ? { isGameDetail: true, gameId: id } : { isGameDetail: false, gameId: null };
}

export function resolveGameDetailPath(idOrSlug: string): string {
  const clean = sanitizeMapId(idOrSlug);
  return clean ? `/games/${clean}` : '/catalog';
}
