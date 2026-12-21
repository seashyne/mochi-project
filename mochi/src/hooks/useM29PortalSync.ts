// Syncs initial public D1 announcements/groups, handles 30s live user presence
// heartbeats, and parses/pushes /games/:id detail & shard follow routes.

import { useEffect } from 'react';
import { communitySocialApi } from '../api/communitySocial';
import { readShardParam } from '../api/rooms';
import type { GameSummary } from '../api/types';
import { canAccessAdminPortal, isAdminPathname } from '../api/admin';
import {
  getLegalKindFromPathname,
  getNavTabFromPathname,
  isCreditsPathname,
  isPlayPathname,
  parseGameDetailPathname,
  parsePlayRoute,
  parseProfilePathname
} from '../routes/studioRouting';
import type { LegalPageKind } from '../components/legal/LegalPage';
import { useSocialStore } from '../store/useSocialStore';
import type { MochiNavTab } from '../components/MochiNavbar';

export function useM29PortalSync(params: {
  token: string | null;
  activeTab: MochiNavTab;
  activeGameId: string | null;
}): void {
  const { token, activeTab, activeGameId } = params;
  const syncCommunityPublic = useSocialStore((s) => s.syncCommunityPublic);

  useEffect(() => {
    void syncCommunityPublic(token);
  }, [token, syncCommunityPublic]);

  useEffect(() => {
    if (!token) return;
    const report = () => {
      const parsedShard = typeof window !== 'undefined' ? readShardParam(window.location.search) : undefined;
      const inGame = activeTab === 'player';
      const status = inGame ? 'in_game' : 'online';
      void communitySocialApi
        .sendPresence(
          { status, gameId: inGame ? (activeGameId || 'lobby') : null, shard: inGame ? (parsedShard ?? 0) : null },
          token
        )
        .catch(() => {});
    };

    report();
    const id = window.setInterval(report, 30_000);
    return () => {
      window.clearInterval(id);
    };
  }, [token, activeTab, activeGameId]);
}

export function usePortalPopStateSync(setters: {
  setIsCreditsView: (v: boolean) => void;
  setLegalKind: (v: LegalPageKind | null) => void;
  setPlayMapId: (v: string | null) => void;
  setDetailGameId: (v: string | null) => void;
  setProfileLookup: (v: string | null) => void;
  setActiveTab: (v: MochiNavTab) => void;
}): void {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => {
      const path = window.location.pathname;
      if (isCreditsPathname(path)) { setters.setIsCreditsView(true); return; }
      setters.setIsCreditsView(false);
      const legal = getLegalKindFromPathname(path);
      setters.setLegalKind((legal as LegalPageKind) || null);
      if (legal) return;
      const profileRoute = parseProfilePathname(path);
      if (profileRoute.isProfile) {
        setters.setPlayMapId(null); setters.setDetailGameId(null);
        setters.setProfileLookup(profileRoute.identifier); setters.setActiveTab('profile');
        return;
      }
      const gameRoute = parseGameDetailPathname(path);
      if (gameRoute.isGameDetail) {
        setters.setPlayMapId(null); setters.setProfileLookup(null);
        setters.setDetailGameId(gameRoute.gameId); setters.setActiveTab('game');
        return;
      }
      setters.setProfileLookup(null); setters.setDetailGameId(null);
      if (isAdminPathname(path)) { setters.setActiveTab('admin'); }
      else if (isPlayPathname(path)) { setters.setPlayMapId(parsePlayRoute(path).mapId); setters.setActiveTab('player'); }
      else {
        setters.setPlayMapId(null);
        setters.setActiveTab((getNavTabFromPathname(path) as MochiNavTab) || 'home');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
}

export { canAccessAdminPortal };

export function resolveFollowUrlSearch(_game: GameSummary, shard?: number): string {
  return shard !== undefined && Number.isFinite(shard) ? `?shard=${shard}` : '';
}
