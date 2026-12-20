// Account & Settings section of the Studio Hub: profile identity, signed-in
// devices, appearance/theme controls, and account switching actions.

import React, { useState } from 'react';
import { Download, LogOut, Moon, RefreshCw, Sun, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { MOCHI_VERSIONS } from '../../config/version';
import { checkNativeUpdate, isTauri } from '../../native/tauriBridge';
import { AccountSessionsStrip } from '../common/AccountSessionsStrip';
import { UserAvatar } from '../common/UserAvatar';

export interface StudioHubAccountSectionProps {
  theme: string;
  presetName: string;
  onToggleTheme: () => void;
  onOpenAuthMode: (mode: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onBackToPortal?: () => void;
}

export const StudioHubAccountSection: React.FC<StudioHubAccountSectionProps> = ({
  theme,
  presetName,
  onToggleTheme,
  onOpenAuthMode,
  onSignOut,
  onBackToPortal
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const isDark = theme === 'dark';
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateUrl, setUpdateUrl] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    setUpdateUrl(null);
    try {
      const res = await checkNativeUpdate();
      if (res?.updateAvailable && res.downloadUrl?.startsWith('https://')) {
        setUpdateMsg(`Update available: v${res.latestVersion}`);
        setUpdateUrl(res.downloadUrl);
      } else {
        setUpdateMsg(`Up to date (v${res?.currentVersion ?? MOCHI_VERSIONS.studio.version})`);
      }
    } catch {
      setUpdateMsg('Update server unreachable');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <section data-testid="studio-hub-account-section" className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-studio-text">{t.team.accountSectionTitle}</h2>
        <p className="text-sm text-studio-muted mt-1">{t.team.accountSectionHint}</p>
      </div>

      <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar
            name={user?.displayName || user?.username || 'Mochi'}
            avatarUrl={user?.avatarUrl ?? null}
            size="lg"
          />
          <div className="min-w-0">
            <div className="text-base font-bold text-studio-text truncate">
              {user?.displayName || user?.username || t.team.communityPersonalProject}
            </div>
            <div className="text-xs text-studio-muted truncate">
              {user?.username ? `@${user.username}` : t.team.accountSettingsNav}
            </div>
            {user?.email && <div className="text-xs text-studio-muted truncate">{user.email}</div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="studio-account-signup-btn"
            onClick={() => onOpenAuthMode('signup')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.team.createAccountBtn}</span>
          </button>
          <button
            type="button"
            data-testid="studio-account-switch-btn"
            onClick={() => onOpenAuthMode('signin')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card hover:bg-studio-card border border-studio-border text-studio-text flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.team.switchAccountBtn}</span>
          </button>
          <button
            type="button"
            data-testid="studio-account-signout-btn"
            onClick={onSignOut}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card hover:bg-studio-danger/15 border border-studio-border text-studio-muted hover:text-studio-danger flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.team.studioSignOutBtn}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-3">
        <h3 className="text-sm font-bold text-studio-text">{t.team.studioPreferencesTitle}</h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm text-studio-text">
            {isDark ? <Moon className="w-4 h-4 text-studio-accent" aria-hidden="true" /> : <Sun className="w-4 h-4 text-studio-accent" aria-hidden="true" />}
            <span>{presetName}</span>
          </span>
          <button
            type="button"
            data-testid="studio-account-theme-btn"
            onClick={onToggleTheme}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card hover:bg-studio-card border border-studio-border text-studio-text transition-studio-transform duration-fast ease-studio-out"
          >
            {t.pages.themeStoreNav}
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-3">
        <h3 className="text-sm font-bold text-studio-text">{t.team.activeDevicesHeader}</h3>
        <AccountSessionsStrip tone="studio" />
      </div>

      {isTauri() && (
        <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-studio-text">Desktop Client</h3>
              <p className="text-xs font-mono text-studio-muted mt-0.5">
                Mochi Studio v{MOCHI_VERSIONS.studio.version} ({MOCHI_VERSIONS.studio.semver})
              </p>
            </div>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdate()}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card border border-studio-border text-studio-text inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Check for Updates</span>
            </button>
          </div>
          {updateMsg && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-studio-muted">
              <span>{updateMsg}</span>
              {updateUrl && (
                <a
                  href={updateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-studio-accent font-semibold hover:underline"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.pages.nativeUpdateBtn}</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {onBackToPortal && (
        <div>
          <button
            type="button"
            data-testid="studio-account-back-portal-btn"
            onClick={onBackToPortal}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
          >
            {t.creatorPortal.linkPlayer}
          </button>
        </div>
      )}
    </section>
  );
};
