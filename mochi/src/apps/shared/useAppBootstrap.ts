// Shared boot sequence for both split apps: theme, preferences, session and the
// physics kernel. Kept in one place so Studio and Player can never drift apart.

import { useEffect } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useThemeStore } from '../../store/useThemeStore';
import { usePreferenceStore } from '../../store/usePreferenceStore';
import { shopApi } from '../../api/shop';
import { initWasmPhysics } from '../../engine/physics/wasmPhysics';
import type { UserProfile } from '../../api/types';

export interface AppBootstrapState {
  user: UserProfile | null;
  token: string | null;
  isInitialized: boolean;
  logout: () => void;
}

export function useAppBootstrap(): AppBootstrapState {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const initialize = useAuthStore((s) => s.initialize);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    useThemeStore.getState().initTheme();
    usePreferenceStore.getState().initPreferences();
    void initialize();
    void initWasmPhysics();
  }, [initialize]);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!isInitialized) return;
    if (!userId || !token) {
      useThemeStore.getState().syncOwnedThemes([]);
      return;
    }
    shopApi
      .getInventory(token)
      .then((inv) => {
        useThemeStore.getState().syncOwnedThemes(inv.map((entry) => entry.itemId));
      })
      .catch(() => {});
  }, [isInitialized, userId, token]);

  return { user, token, isInitialized, logout };
}
