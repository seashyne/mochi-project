// Footer cluster of the Studio Hub sidebar: account chip, theme quick-toggle,
// sign-in / sign-up actions for signed-out visitors, and portal back-link.

import React from 'react';
import { LogIn, Moon, Sun, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { UserAvatar } from '../common/UserAvatar';

export interface StudioHubSidebarFooterProps {
  native: boolean;
  theme: string;
  presetName: string;
  onToggleTheme: () => void;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  onOpenAccount: () => void;
  onRequireAuth?: () => void;
  onOpenAuthMode?: (mode: 'signin' | 'signup') => void;
  onBackToPortal?: () => void;
}

export const StudioHubSidebarFooter: React.FC<StudioHubSidebarFooterProps> = ({
  native,
  theme,
  presetName,
  onToggleTheme,
  username,
  displayName,
  avatarUrl,
  onOpenAccount,
  onRequireAuth,
  onOpenAuthMode,
  onBackToPortal
}) => {
  const { t } = useI18n();
  const signedIn = Boolean(username);
  const isDark = theme === 'dark';

  return (
    <div className="pt-3 mt-3 border-t border-studio-border/60 space-y-2" data-testid="studio-hub-sidebar-footer">
      {signedIn ? (
        <button
          type="button"
          data-testid="studio-sidebar-account-btn"
          onClick={onOpenAccount}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-studio-panel hover:bg-studio-card border border-studio-border text-start transition-studio-transform duration-fast ease-studio-out"
        >
          <UserAvatar name={displayName || username || 'Mochi'} avatarUrl={avatarUrl} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-studio-text truncate">{displayName || username}</span>
            {username && <span className="block text-[11px] text-studio-muted truncate">@{username}</span>}
          </span>
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="studio-sidebar-signin-btn"
            onClick={() => (onOpenAuthMode ? onOpenAuthMode('signin') : onRequireAuth?.())}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.auth.signInTitle}</span>
          </button>
          <button
            type="button"
            data-testid="studio-sidebar-signup-btn"
            onClick={() => (onOpenAuthMode ? onOpenAuthMode('signup') : onRequireAuth?.())}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-text flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.nav.signUp}</span>
          </button>
        </div>
      )}

      <button
        type="button"
        data-testid="studio-sidebar-theme-btn"
        onClick={onToggleTheme}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-studio-panel hover:bg-studio-card border border-studio-border text-xs font-semibold text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
      >
        <span className="flex items-center gap-2 min-w-0">
          {isDark ? <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          <span className="truncate">{presetName}</span>
        </span>
        <span className="text-[10px] uppercase tracking-wide text-studio-muted">{isDark ? 'Dark' : 'Light'}</span>
      </button>

      {onBackToPortal && !native && (
        <button
          type="button"
          data-testid="studio-sidebar-portal-btn"
          onClick={onBackToPortal}
          className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
        >
          {t.creatorPortal.linkPlayer}
        </button>
      )}
    </div>
  );
};
