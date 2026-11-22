// Auth modal state, deep-link hash listener (#/signin, #/signup, #/qr),
// and URL cleanup extracted from App.tsx to keep the shell under 300 lines.

import { useEffect, useState } from 'react';
import { canAccessAdminPortal } from '../api/admin';
import type { UserProfile } from '../api/types';
import type { AuthMode } from '../components/AuthModal';
import type { MochiNavTab } from '../components/MochiNavbar';
import {
  getAuthModeFromHash,
  isPlayPathname,
  parsePlayRoute
} from '../routes/studioRouting';

export function usePortalAuthModal(params: {
  activeTab: MochiNavTab;
  navigateToTab: (tab: MochiNavTab, mapId?: string | null) => void;
}) {
  const { activeTab, navigateToTab } = params;
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleHash = () => {
      const mode = getAuthModeFromHash(window.location.hash);
      if (mode) {
        setAuthMode(mode as AuthMode);
        setIsAuthModalOpen(true);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const handleOpenAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
  };

  const handleCloseAuth = () => {
    setIsAuthModalOpen(false);
    if (typeof window !== 'undefined' && window.location.hash && getAuthModeFromHash(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleAuthSuccess = (authenticatedUser: UserProfile) => {
    handleCloseAuth();
    if (activeTab === 'admin' && canAccessAdminPortal(authenticatedUser)) {
      navigateToTab('admin');
      return;
    }
    if (activeTab === 'player' || isPlayPathname(window.location.pathname)) {
      navigateToTab('player', parsePlayRoute(window.location.pathname).mapId);
      return;
    }
    navigateToTab('home');
  };

  return {
    isAuthModalOpen,
    authMode,
    handleOpenAuth,
    handleCloseAuth,
    handleAuthSuccess
  };
}
