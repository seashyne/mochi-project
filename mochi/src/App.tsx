// Mochi Player app root: portal, catalog, social surfaces and the game viewport.
// Studio lives in its own build; this app only deep-links into it.

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { MochiNavbar, MochiNavTab } from './components/MochiNavbar';
import { Sidebar } from './components/Sidebar';
import { AppContent } from './components/AppContent';
import { Footer } from './components/Footer';
import { PortalAuthOverlays } from './components/PortalAuthOverlays';
import { useAvatarStore } from './store/useAvatarStore';
import { useSocialStore } from './store/useSocialStore';
import { gamesApi } from './api/games';
import { GameSummary } from './api/types';
import {
  parseStudioRoute, parsePlayRoute, resolveStudioExternalUrl, resolveNavPath,
  resolvePlayPath, isStudioPathname, getNavTabFromPathname,
  buildMapGameSummary, isCreditsPathname,
  resolveLegalPath, getLegalKindFromPathname, parseProfilePathname,
  parseGameDetailPathname, resolveGameDetailPath
} from './routes/studioRouting';
import { CreditsPage } from './pages/CreditsPage';
import { LegalPage, LegalPageKind } from './components/legal/LegalPage';
import { InstallPrompt } from './components/InstallPrompt';
import { useInstallPrompt } from './pwa/useInstallPrompt';
import { useAppBootstrap } from './apps/shared/useAppBootstrap';
import { AppLoadingScreen } from './apps/shared/AppLoadingScreen';
import { useM29PortalSync, usePortalPopStateSync } from './hooks/useM29PortalSync';
import { usePortalAuthModal } from './hooks/usePortalAuthModal';
import { useResponsiveSidebar } from './hooks/useResponsiveSidebar';
import { NativeUpdateBanner } from './components/common/NativeUpdateBanner';
import { NativeWindowBar } from './components/common/NativeWindowBar';
import { useDesktopShellGuard } from './native/useDesktopShellGuard';

export const App: React.FC = () => {
  const isNativeDesktop = useDesktopShellGuard();
  const installPrompt = useInstallPrompt();
  const { user, token, isInitialized, logout } = useAppBootstrap();

  const [activeTab, setActiveTab] = useState<MochiNavTab>(() => {
    if (typeof window === 'undefined') return 'home';
    const tab = getNavTabFromPathname(window.location.pathname);
    return (tab as MochiNavTab) || 'home';
  });
  const [playMapId, setPlayMapId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parsePlayRoute(window.location.pathname).mapId : null
  );
  const [detailGameId, setDetailGameId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseGameDetailPathname(window.location.pathname).gameId : null
  );
  const [isCreditsView, setIsCreditsView] = useState<boolean>(() =>
    typeof window !== 'undefined' && isCreditsPathname(window.location.pathname)
  );
  const [legalKind, setLegalKind] = useState<LegalPageKind | null>(() =>
    (typeof window !== 'undefined' ? getLegalKindFromPathname(window.location.pathname) : null) as
      | LegalPageKind
      | null
  );
  const [isSidebarOpen, setIsSidebarOpen] = useResponsiveSidebar();
  const [isPlayerMenuOpen, setIsPlayerMenuOpen] = useState(false);
  const [isGameSettingsOpen, setIsGameSettingsOpen] = useState(false);
  const [profileLookup, setProfileLookup] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseProfilePathname(window.location.pathname).identifier : null
  );
  // The catalog starts empty and is filled only with games that real creators published.
  const [games, setGames] = useState<GameSummary[]>([]);
  const [activeGame, setActiveGame] = useState<GameSummary | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');

  const openStudioApp = useCallback((mapId?: string | null) => {
    if (typeof window === 'undefined') return;
    window.open(resolveStudioExternalUrl(mapId), '_blank', 'noopener');
  }, []);

  const navigateToLegal = useCallback((kind: LegalPageKind) => {
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const target = resolveLegalPath(kind);
      if (window.location.pathname !== target) window.history.pushState({}, '', target);
    }
    setIsCreditsView(false);
    setLegalKind(kind);
    setActiveTab('home');
  }, []);

  const navigateToTab = useCallback((nextTab: MochiNavTab, mapId?: string | null) => {
    if (nextTab === 'studio') { openStudioApp(mapId); return; }
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const target =
        nextTab === 'player' && mapId
          ? resolvePlayPath(mapId)
          : nextTab === 'game' && mapId
            ? resolveGameDetailPath(mapId)
            : resolveNavPath(nextTab);
      if (`${window.location.pathname}${window.location.search}` !== target) {
        window.history.pushState({}, '', target);
      }
    }
    setPlayMapId(nextTab === 'player' ? mapId || null : null);
    setDetailGameId(nextTab === 'game' ? mapId || null : null);
    if (nextTab !== 'profile') setProfileLookup(null);
    setIsPlayerMenuOpen(false);
    setIsGameSettingsOpen(false);
    setLegalKind(null);
    setActiveTab(nextTab);
  }, [openStudioApp]);

  const refreshPublishedGames = useCallback(async () => {
    try {
      const res = await gamesApi.list({ limit: 24 });
      if (!res?.games || !Array.isArray(res.games)) return;
      const published = res.games.filter((g) => !g.status || g.status === 'published');
      setGames(published);
      setActiveGame((curr) =>
        curr && published.some((g) => g.id === curr.id) ? curr : published[0] ?? null
      );
    } catch { /* Keep the last known catalog when the request fails. */ }
  }, []);

  useEffect(() => { void refreshPublishedGames(); }, [refreshPublishedGames]);
  useEffect(() => { void useAvatarStore.getState().load(); }, [user?.id]);
  useEffect(() => {
    if (user?.id && token) void useSocialStore.getState().syncFromCloud(token);
    else useSocialStore.getState().clearCloudSession();
  }, [user?.id, token]);

  const { isAuthModalOpen, authMode, isAvatarSetupOpen, closeAvatarSetup, handleOpenAuth, handleCloseAuth, handleAuthSuccess } =
    usePortalAuthModal({ activeTab, navigateToTab, isInitialized, user });

  const handleOpenProfile = useCallback(() => {
    setProfileLookup(null);
    navigateToTab('profile');
  }, [navigateToTab]);

  const clearProfileLookup = useCallback(() => {
    setProfileLookup(null);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const target = resolveNavPath('profile');
      if (window.location.pathname !== target) window.history.pushState({}, '', target);
    }
  }, []);

  usePortalPopStateSync({
    setIsCreditsView,
    setLegalKind,
    setPlayMapId,
    setDetailGameId,
    setProfileLookup,
    setActiveTab
  });
  useM29PortalSync({ token, activeTab, activeGameId: playMapId || activeGame?.id || null });

  // Legacy /studio links now hand off to the dedicated Studio app.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isStudioPathname(window.location.pathname)) return;
    const { mapId } = parseStudioRoute(window.location.pathname, window.location.search);
    window.location.href = resolveStudioExternalUrl(mapId);
  }, []);

  const handleRequestPlay = (game: GameSummary, shard?: number, accessCode?: string) => {
    if (!user) { handleOpenAuth('signin'); return; }
    setActiveGame(game);
    const qs = accessCode ? `?accessCode=${encodeURIComponent(accessCode)}` : shard !== undefined ? `?shard=${shard}` : '';
    if (qs && typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({}, '', `${resolvePlayPath(game.id)}${qs}`);
      setPlayMapId(game.id);
      setDetailGameId(null);
      setActiveTab('player');
      return;
    }
    navigateToTab('player', game.id);
  };
  const handleInspectGame = (game: GameSummary) => navigateToTab('game', game.id);
  const handleFollowFriend = (gameId: string, shard?: number | null, accessCode?: string) => {
    const match = games.find((g) => g.id === gameId || g.slug === gameId) ?? buildMapGameSummary(gameId, user?.id);
    handleRequestPlay(match, shard ?? undefined, accessCode);
  };
  const handleOpenCreator = (identifier: string) => {
    setProfileLookup(identifier);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({}, '', `/profile/${encodeURIComponent(identifier)}`);
    }
    setActiveTab('profile');
  };
  const currentPlayGame = useMemo(() => {
    if (playMapId) {
      const match = games.find((g) => g.id === playMapId || g.slug === playMapId);
      return match || (activeGame?.id === playMapId ? activeGame : buildMapGameSummary(playMapId, user?.id));
    }
    return activeGame;
  }, [playMapId, games, activeGame, user]);

  const detailGame = useMemo(() => {
    if (!detailGameId) return null;
    return games.find((g) => g.id === detailGameId || g.slug === detailGameId) ?? detailGameId;
  }, [detailGameId, games]);

  if (!isInitialized) return <AppLoadingScreen />;
  if (isCreditsView) return <CreditsPage />;
  if (legalKind) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[var(--mochi-bg)] text-[color:var(--mochi-text)] flex flex-col font-sans transition-colors">
        <main className="flex-1 flex flex-col min-w-0"><LegalPage kind={legalKind} /></main>
        <Footer onNavigateLegal={navigateToLegal} />
      </div>
    );
  }

  const isPlayerMode = activeTab === 'player' && Boolean(user);
  const isAppShell = Boolean(user) || isNativeDesktop;
  const shellClass = isPlayerMode
    ? 'h-screen h-[100dvh] overflow-hidden bg-tone-bg text-tone-text flex flex-col font-sans relative'
    : `${isAppShell ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen min-h-[100dvh]'} bg-[var(--mochi-bg)] text-[color:var(--mochi-text)] flex flex-col font-sans transition-colors`;

  return (
    <div className={shellClass} data-player-route={activeTab}>
      <NativeWindowBar appMode="player" subtitle={isPlayerMode ? currentPlayGame?.title : activeTab.toUpperCase()} />
      {!isPlayerMode && (
        <MochiNavbar
          user={user}
          activeTab={activeTab}
          onOpenAuth={() => handleOpenAuth('signin')}
          onOpenProfile={handleOpenProfile}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onLogout={() => { logout(); navigateToTab('home'); }}
          onNavigateTab={(tab) => {
            if (tab === 'studio') {
              if (!user) { handleOpenAuth('signin'); return; }
              openStudioApp();
              return;
            }
            if (tab === 'player' && !user) { handleOpenAuth('signin'); return; }
            navigateToTab(tab);
          }}
          onSearch={(query) => { setCatalogSearch(query); navigateToTab('catalog'); }}
        />
      )}

      <NativeUpdateBanner />
      <div className={isAppShell ? 'flex-1 flex min-w-0 min-h-0 overflow-hidden relative' : 'flex-1 flex min-w-0'}>
        {user && (
          <Sidebar
            user={user}
            overlay={isPlayerMode}
            collapsible={!isPlayerMode}
            isOpen={isPlayerMode ? isPlayerMenuOpen : isSidebarOpen}
            onClose={isPlayerMode ? () => setIsPlayerMenuOpen(false) : () => setIsSidebarOpen(false)}
            onOpenGameSettings={isPlayerMode ? () => setIsGameSettingsOpen(true) : undefined}
            onLeaveGame={isPlayerMode ? () => navigateToTab('home') : undefined}
            activeSection={activeTab}
            onSelectSection={(sec) => {
              if (sec === 'studio') { openStudioApp(); return; }
              navigateToTab(sec as MochiNavTab);
            }}
            onOpenProfile={handleOpenProfile}
            onLogout={() => { logout(); navigateToTab('home'); }}
          />
        )}

        <main key={activeTab} className={isPlayerMode ? 'flex-1 flex flex-col min-w-0 h-full overflow-hidden relative' : isAppShell ? 'flex-1 flex flex-col min-w-0 h-full overflow-y-auto' : 'flex-1 flex flex-col min-w-0'}>
          <AppContent
            activeTab={activeTab}
            user={user}
            games={games}
            activeGame={activeGame}
            playMapId={playMapId}
            currentPlayGame={currentPlayGame}
            catalogSearch={catalogSearch}
            detailGame={detailGame}
            profileLookup={profileLookup}
            onClearProfileLookup={clearProfileLookup}
            onPlayGame={handleRequestPlay}
            onInspectGame={handleInspectGame}
            onFollowFriend={handleFollowFriend}
            onOpenCreator={handleOpenCreator}
            onNavigateTab={navigateToTab}
            onOpenAuth={handleOpenAuth}
            onSignOut={() => { logout(); navigateToTab('home'); }}
            onOpenProfile={handleOpenProfile}
            onCatalogChanged={() => void refreshPublishedGames()}
            isPlayerMenuOpen={isPlayerMenuOpen}
            onTogglePlayerMenu={() => setIsPlayerMenuOpen((open) => !open)}
            onLeaveGame={() => navigateToTab('home')}
            isGameSettingsOpen={isGameSettingsOpen}
            onOpenGameSettings={() => setIsGameSettingsOpen(true)}
            onCloseGameSettings={() => setIsGameSettingsOpen(false)}
          />
        </main>
      </div>

      <PortalAuthOverlays isAuthModalOpen={isAuthModalOpen} authMode={authMode} isAvatarSetupOpen={isAvatarSetupOpen} userId={user?.id} onCloseAuth={handleCloseAuth} onAuthSuccess={handleAuthSuccess} onCloseAvatarSetup={closeAvatarSetup} onOpenAvatarPage={() => navigateToTab('avatar')} />
      {!isAppShell && <Footer onNavigateLegal={navigateToLegal} />}
      {!isNativeDesktop && (
        <InstallPrompt {...installPrompt} hidden={activeTab === 'player' || isAuthModalOpen} onInstall={installPrompt.install} onDismiss={installPrompt.dismiss} />
      )}
    </div>
  );
};

export default App;
