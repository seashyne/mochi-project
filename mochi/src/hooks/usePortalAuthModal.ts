// Auth modal state, deep-link hash listener (#/signin, #/signup, #/qr),
// and URL cleanup extracted from App.tsx to keep the shell under 300 lines.

import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { canAccessAdminPortal } from '../api/admin';
import type { UserProfile } from '../api/types';
import type { AuthMode } from '../components/AuthModal';
import type { MochiNavTab } from '../components/MochiNavbar';
import { shouldPromptAvatarSetup } from '../components/avatar/avatarOnboarding';
import {
  getAuthModeFromHash,
  isPlayPathname,
  parsePlayRoute
} from '../routes/studioRouting';

export function shouldOpenNativeLogin(isInitialized: boolean, hasUser: boolean, isNative: boolean): boolean {
  return isInitialized && !hasUser && isNative;
}

export function usePortalAuthModal(params: {
  activeTab: MochiNavTab;
  navigateToTab: (tab: MochiNavTab, mapId?: string | null) => void;
  isInitialized: boolean;
  user: UserProfile | null;
}) {
  const { activeTab, navigateToTab, isInitialized, user } = params;
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [isAvatarSetupOpen, setIsAvatarSetupOpen] = useState(false);
  const nativeLoginGateDone = useRef(false);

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

  // Native APKs show the branded splash for 2s, then the app asks for sign-in
  // once. Web keeps the landing page as its anonymous entry point.
  useEffect(() => {
    if (nativeLoginGateDone.current) return;
    if (!shouldOpenNativeLogin(isInitialized, Boolean(user), Capacitor.isNativePlatform())) return;
    nativeLoginGateDone.current = true;
    setAuthMode('signin');
    setIsAuthModalOpen(true);
  }, [isInitialized, user]);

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

  const handleAuthSuccess = (authenticatedUser: UserProfile, completedMode?: AuthMode) => {
    const modeAtSubmit = completedMode ?? authMode;
    handleCloseAuth();
    if (shouldPromptAvatarSetup(authenticatedUser.id, modeAtSubmit)) {
      setIsAvatarSetupOpen(true);
    }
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
    isAvatarSetupOpen,
    closeAvatarSetup: () => setIsAvatarSetupOpen(false),
    handleOpenAuth,
    handleCloseAuth,
    handleAuthSuccess
  };
}
