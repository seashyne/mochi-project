// Footer cluster of the Studio Hub sidebar: clean theme toggle, sign-in/sign-up
// for guests, and styled Player Portal launcher (zero duplicated profile card).

import React from 'react';
import { ExternalLink, LogIn, Moon, Sun, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/context';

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
  onRequireAuth,
  onOpenAuthMode,
  onBackToPortal
}) => {
  const { t } = useI18n();
  const signedIn = Boolean(username);
  const isDark = theme === 'dark';

  return (
    <div className="pt-3.5 mt-3.5 border-t border-studio-border/65 space-y-2" data-testid="studio-hub-sidebar-footer">
      {!signedIn && (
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

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="studio-sidebar-theme-btn"
          onClick={onToggleTheme}
          className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-studio-panel hover:bg-studio-card border border-studio-border text-xs font-semibold text-studio-text transition-studio-transform duration-fast ease-studio-out"
        >
          <span className="flex items-center gap-2 min-w-0">
            {isDark ? <Moon className="w-3.5 h-3.5 text-studio-accent shrink-0" aria-hidden="true" /> : <Sun className="w-3.5 h-3.5 text-studio-warning shrink-0" aria-hidden="true" />}
            <span className="truncate">{presetName}</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-studio-muted shrink-0">
            {isDark ? 'Dark' : 'Light'}
          </span>
        </button>

        {onBackToPortal && !native && (
          <button
            type="button"
            data-testid="studio-sidebar-portal-btn"
            onClick={onBackToPortal}
            title={t.creatorPortal.linkPlayer}
            className="px-3 py-2 rounded-xl bg-studio-panel hover:bg-studio-card border border-studio-border text-xs font-semibold text-studio-muted hover:text-studio-text inline-flex items-center gap-1.5 shrink-0 transition-studio-transform duration-fast ease-studio-out"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.creatorPortal.linkPlayer}</span>
          </button>
        )}
      </div>
    </div>
  );
};
