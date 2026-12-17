// Mochi Studio app root: creator-only shell served from its own build.
// It shares the engine, API client and auth store with the Player app but never
// ships the portal, social or catalog surfaces.

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { StudioHub } from '../../components/studio/StudioHub';
import { StudioAuthGate } from '../../components/studio/StudioAuthGate';
import { AuthModal, AuthMode } from '../../components/AuthModal';
import type { GameSummary, UserProfile } from '../../api/types';
import {
  parseStudioRoute,
  resolveWebPortalUrl,
  resolvePlayerExternalUrl,
  getAuthModeFromHash,
  isStudioSubdomain
} from '../../routes/studioRouting';
import { useAppBootstrap } from '../shared/useAppBootstrap';
import { AppLoadingScreen } from '../shared/AppLoadingScreen';
import { consumePendingDeepLink } from '../../native/tauriBridge';
import { useDesktopShellGuard } from '../../native/useDesktopShellGuard';
import { NativeUpdateBanner } from '../../components/common/NativeUpdateBanner';
import { NativeWindowBar } from '../../components/common/NativeWindowBar';

// The editor viewport, gizmos and asset panels only load once a map is opened,
// so the Studio hub stays light.
const StudioPage = React.lazy(() => import('../../pages/StudioPage'));

function readStudioMapId(): string | null {
  if (typeof window === 'undefined') return null;
  return parseStudioRoute(window.location.pathname, window.location.search, window.location.hostname).mapId;
}

export const StudioApp: React.FC = () => {
  const { user, isInitialized } = useAppBootstrap('studio');
  useDesktopShellGuard();
  const onStudioHost = typeof window !== 'undefined' && isStudioSubdomain(window.location.hostname);

  const [mapId, setMapId] = useState<string | null>(readStudioMapId);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');

  useEffect(() => {
    if (typeof document !== 'undefined') document.title = 'Mochi Studio';
    if (typeof window === 'undefined') return undefined;
    const suppressNativeMenu = (event: MouseEvent) => event.preventDefault();
    window.addEventListener('contextmenu', suppressNativeMenu, true);
    return () => window.removeEventListener('contextmenu', suppressNativeMenu, true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleHash = () => {
      const mode = getAuthModeFromHash(window.location.hash);
      if (mode) {
        setAuthMode(mode as AuthMode);
        setIsAuthOpen(true);
      }
    };
    const handlePopState = () => setMapId(readStudioMapId());
    handleHash();
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const navigateToMap = useCallback((nextId: string | null) => {
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const target = onStudioHost ? (nextId ? `/${nextId}` : '/') : nextId ? `/studio/${nextId}` : '/studio';
      if (window.location.pathname !== target) window.history.pushState({}, '', target);
    }
    setMapId(nextId);
  }, [onStudioHost]);

  useEffect(() => {
    void consumePendingDeepLink().then((route) => {
      if (route && route.kind === 'studio' && route.targetId) {
        navigateToMap(route.targetId);
      }
    });
  }, [navigateToMap]);

  const handleCloseAuth = () => {
    setIsAuthOpen(false);
    if (typeof window !== 'undefined' && window.location.hash && getAuthModeFromHash(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleAuthSuccess = (_authenticatedUser: UserProfile) => {
    handleCloseAuth();
  };

  const handleOpenMap = (nextId: string) => {
    navigateToMap(nextId);
  };

  const handleGamePublished = (game: GameSummary) => {
    if (typeof window === 'undefined') return;
    window.open(resolvePlayerExternalUrl(game.id), '_blank', 'noopener');
  };

  const handleBackToPortal = () => {
    if (typeof window === 'undefined') return;
    window.location.href = resolveWebPortalUrl();
  };

  if (!isInitialized) return <AppLoadingScreen background="#16171d" mode="studio" />;

  // Same sign-in agreement as the Player portal: the workbench and the hub
  // require an account. `user` is the session the shared AuthModal issues.
  if (!user) {
    return (
      <div
        onContextMenu={(event) => event.preventDefault()}
        className="h-screen w-screen overflow-hidden bg-studio-bg text-studio-text flex flex-col font-sans select-none"
      >
        {!mapId && <NativeWindowBar appMode="studio" subtitle="Sign In" />}
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <StudioAuthGate
            onOpenSignIn={() => { setAuthMode('signin'); setIsAuthOpen(true); }}
            onOpenSignUp={() => { setAuthMode('signup'); setIsAuthOpen(true); }}
          />
        </main>
        <AuthModal
          isOpen={isAuthOpen}
          onClose={handleCloseAuth}
          onSuccess={handleAuthSuccess}
          initialMode={authMode}
        />
      </div>
    );
  }

  return (
    <div
      onContextMenu={(event) => event.preventDefault()}
      className="h-screen w-screen overflow-hidden bg-studio-bg text-studio-text flex flex-col font-sans select-none"
    >
      {!mapId && <NativeWindowBar appMode="studio" subtitle="Project Workbench" />}
      <NativeUpdateBanner />
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {!mapId ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <StudioHub
              onOpenMap={handleOpenMap}
              onRequireAuth={() => { setAuthMode('signin'); setIsAuthOpen(true); }}
              onBackToPortal={handleBackToPortal}
            />
          </div>
        ) : (
          <Suspense fallback={<AppLoadingScreen background="#16171d" mode="studio" />}>
            <StudioPage
              key={mapId}
              mapId={mapId}
              onGamePublished={handleGamePublished}
              onOpenProject={navigateToMap}
              onExit={() => navigateToMap(null)}
            />
          </Suspense>
        )}
      </main>
      <AuthModal
        isOpen={isAuthOpen}
        onClose={handleCloseAuth}
        onSuccess={handleAuthSuccess}
        initialMode={authMode}
      />
    </div>
  );
};

export default StudioApp;
