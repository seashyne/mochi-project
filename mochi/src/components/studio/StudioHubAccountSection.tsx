// Full-width 2-column Bento Account & Settings view for Studio Hub:
// profile photo upload + display name edit, appearance/language/startup preferences,
// and clean single-card Signed-In Devices list without wasted screen void.

import React, { useRef, useState } from 'react';
import { Camera, Check, Download, ExternalLink, Globe, Laptop, LogOut, Moon, RefreshCw, Sun, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { Language } from '../../i18n/types';
import { useAuthStore } from '../../store/useAuthStore';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { useAccountSessionsStore } from '../../store/useAccountSessionsStore';
import { authApi } from '../../api/auth';
import { profileSessionsApi, resizeProfilePhotoFile } from '../../api/profileSessions';
import { MOCHI_VERSIONS } from '../../config/version';
import { checkNativeUpdate, isTauri } from '../../native/tauriBridge';
import { WORKSPACE_PRESETS, type WorkspacePresetId } from './layout/layoutPresets';
import { AccountSessionsStrip } from '../common/AccountSessionsStrip';
import { UserAvatar } from '../common/UserAvatar';
import { StudioThemePicker } from './StudioThemePicker';

const LANGS: { code: Language; label: string }[] = [
  { code: 'th', label: 'TH' },
  { code: 'en', label: 'EN' },
  { code: 'ja', label: 'JA' },
  { code: 'zh', label: 'ZH' },
  { code: 'id', label: 'ID' }
];

export interface StudioHubAccountSectionProps {
  theme: string;
  presetName: string;
  onToggleTheme: () => void;
  onOpenAuthMode: (mode: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onBackToPortal?: () => void;
}

export const StudioHubAccountSection: React.FC<StudioHubAccountSectionProps> = ({
  theme, presetName, onToggleTheme, onOpenAuthMode, onSignOut, onBackToPortal
}) => {
  const { t, lang, setLang } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const sessionsCount = useAccountSessionsStore((s) => s.sessions.length);
  const startupWorkspace = useStudioPreferences((s) => s.defaultStartupWorkspace);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const isDark = theme === 'dark';
  const [nameInput, setNameInput] = useState(user?.displayName || user?.username || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateUrl, setUpdateUrl] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const dataUrl = await resizeProfilePhotoFile(file, 256);
      const res = await profileSessionsApi.uploadAvatarPhoto(dataUrl, token);
      if (res?.user) updateUser(res.user);
      setProfileStatus('Profile photo updated');
    } catch (err) {
      setProfileStatus(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !nameInput.trim()) return;
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const res = await authApi.updateProfile(nameInput.trim());
      if (res?.user) updateUser(res.user);
      setProfileStatus('Display name saved');
    } catch (err) {
      setProfileStatus(err instanceof Error ? err.message : 'Could not save name');
    } finally {
      setSavingProfile(false);
    }
  };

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
    <section data-testid="studio-hub-account-section" className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-studio-text">{t.team.accountSectionTitle}</h2>
          <p className="text-sm text-studio-muted mt-1">{t.team.accountSectionHint}</p>
        </div>
        {onBackToPortal && (
          <button
            type="button"
            data-testid="studio-account-back-portal-btn"
            onClick={onBackToPortal}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-text inline-flex items-center gap-2 transition-studio-transform duration-fast ease-studio-out"
          >
            <ExternalLink className="w-3.5 h-3.5 text-studio-accent" aria-hidden="true" />
            <span>{t.creatorPortal.linkPlayer}</span>
          </button>
        )}
      </div>

      {/* Full-width Profile Hero Card */}
      <div className="rounded-2xl bg-studio-panel border border-studio-border p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar name={user?.displayName || user?.username || 'Mochi'} avatarUrl={user?.avatarUrl ?? null} size="lg" />
              {token && (
                <>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleAvatarUpload(e)} />
                  <button
                    type="button" disabled={savingProfile} onClick={() => fileRef.current?.click()}
                    title="Change profile photo" aria-label="Change profile photo"
                    className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-studio-accent text-studio-on-accent border-2 border-studio-panel flex items-center justify-center shadow-md hover:scale-105 transition-studio-transform duration-fast ease-studio-out"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-lg font-bold text-studio-text truncate">{user?.displayName || user?.username || t.team.communityPersonalProject}</span>
                {user?.role && <span className="px-2 py-0.5 rounded-full bg-studio-accent/18 border border-studio-accent/35 text-[10px] font-bold uppercase tracking-wider text-studio-accent">{user.role}</span>}
              </div>
              <div className="text-xs text-studio-muted truncate">
                {user?.username ? `@${user.username}` : t.team.accountSettingsNav}{user?.email ? ` • ${user.email}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-testid="studio-account-signup-btn" onClick={() => onOpenAuthMode('signup')} className="px-4 py-2 rounded-xl text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" /><span>{t.team.createAccountBtn}</span>
            </button>
            <button type="button" data-testid="studio-account-switch-btn" onClick={() => onOpenAuthMode('signin')} className="px-4 py-2 rounded-xl text-xs font-semibold bg-studio-card hover:bg-studio-card/80 border border-studio-border text-studio-text flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out">
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /><span>{t.team.switchAccountBtn}</span>
            </button>
            <button type="button" data-testid="studio-account-signout-btn" onClick={onSignOut} className="px-4 py-2 rounded-xl text-xs font-semibold bg-studio-bg hover:bg-studio-danger/15 border border-studio-border text-studio-muted hover:text-studio-danger flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out">
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /><span>{t.team.studioSignOutBtn}</span>
            </button>
          </div>
        </div>

        {token && (
          <form onSubmit={(e) => void handleSaveName(e)} className="pt-4 border-t border-studio-border/60 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Display name"
              aria-label="Display name"
              className="flex-1 min-w-[200px] max-w-sm px-3.5 py-2 rounded-xl bg-studio-bg border border-studio-border text-sm text-studio-text focus:outline-none focus:border-studio-accent"
            />
            <button type="submit" disabled={savingProfile || !nameInput.trim()} className="px-4 py-2 rounded-xl text-xs font-bold bg-studio-card hover:bg-studio-accent hover:text-studio-on-accent border border-studio-border text-studio-text inline-flex items-center gap-1.5 disabled:opacity-50 transition-studio-transform duration-fast ease-studio-out">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /><span>Save Name</span>
            </button>
            {profileStatus && <span className="text-xs font-medium text-studio-accent">{profileStatus}</span>}
          </form>
        )}
      </div>

      {/* Full-width Studio Appearance & Visual Theme Gallery */}
      <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-studio-border/60">
          <div>
            <h3 className="text-sm font-bold text-studio-text">{t.team.studioPreferencesTitle}</h3>
            <p className="text-xs text-studio-muted mt-0.5">
              Choose a surface palette, accent hue, and interface comfort scale for Studio.
            </p>
          </div>
          <button
            type="button"
            data-testid="studio-account-theme-btn"
            onClick={onToggleTheme}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-studio-card hover:bg-studio-accent/20 border border-studio-border text-studio-text inline-flex items-center gap-2 transition-studio-transform duration-fast ease-studio-out"
          >
            {isDark ? <Moon className="w-3.5 h-3.5 text-studio-accent" aria-hidden="true" /> : <Sun className="w-3.5 h-3.5 text-studio-warning" aria-hidden="true" />}
            <span>{presetName}</span>
          </button>
        </div>
        <StudioThemePicker showControls />
      </div>

      {/* Balanced 2-Column Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-studio-muted">
                <Globe className="w-3.5 h-3.5 text-studio-accent" aria-hidden="true" /><span>Language</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {LANGS.map((item) => (
                  <button
                    key={item.code} type="button" onClick={() => setLang(item.code)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-studio-transform duration-fast ease-studio-out ${
                      lang === item.code
                        ? 'bg-studio-accent text-studio-on-accent border-studio-accent'
                        : 'bg-studio-bg text-studio-muted border-studio-border hover:text-studio-text'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-studio-border/60 space-y-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-studio-muted">Default Editor Layout</span>
                <select
                  aria-label="Default editor layout" value={startupWorkspace}
                  onChange={(e) => updatePreferences({ defaultStartupWorkspace: e.target.value as WorkspacePresetId })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-studio-bg border border-studio-border text-sm font-medium text-studio-text focus:outline-none focus:border-studio-accent"
                >
                  {WORKSPACE_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            </div>
          </div>

          {isTauri() && (
            <div className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-studio-text">Desktop Client</h3>
                  <p className="text-xs font-mono text-studio-muted mt-0.5">v{MOCHI_VERSIONS.studio.version}</p>
                </div>
                <button type="button" disabled={checkingUpdate} onClick={() => void handleCheckUpdate()} className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card border border-studio-border text-studio-text inline-flex items-center gap-1.5 disabled:opacity-50 transition-studio-transform duration-fast ease-studio-out">
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Check Updates</span>
                </button>
              </div>
              {updateMsg && (
                <div className="flex items-center gap-2 text-xs text-studio-muted">
                  <span>{updateMsg}</span>
                  {updateUrl && <a href={updateUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-studio-accent font-semibold hover:underline"><Download className="w-3.5 h-3.5" /><span>{t.pages.nativeUpdateBtn}</span></a>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-studio-border/60">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-studio-accent" aria-hidden="true" />
              <h3 className="text-sm font-bold text-studio-text">{t.team.activeDevicesHeader}</h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-studio-bg border border-studio-border text-xs font-bold tabular-nums text-studio-muted">
              {sessionsCount}
            </span>
          </div>
          <AccountSessionsStrip tone="studio" bare />
        </div>
      </div>
    </section>
  );
};
