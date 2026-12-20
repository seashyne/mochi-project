// Compact Account & Preferences Popover for MochiNavbar.
// Consolidates Profile, Dark/Light/System segmented switch, native-name expandable
// language picker, Theme Store, Mochi Plus, Settings (with session badge), and Sign Out.

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Globe,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Settings,
  Shirt,
  Sparkles,
  Sun,
  User
} from 'lucide-react';
import { UserProfile } from '../api/types';
import { useI18n } from '../i18n/context';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { useThemeStore, type MochiThemePreference } from '../store/useThemeStore';
import { useAccountSessionsStore } from '../store/useAccountSessionsStore';
import { useAvatarStore } from '../store/useAvatarStore';
import type { MochiNavTab } from './MochiNavbar';
import { UserAvatar } from './common/UserAvatar';

export interface NavbarAccountPopoverProps {
  id: string;
  user: UserProfile;
  isOpen: boolean;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onOpenProfile: () => void;
  onNavigateTab: (tab: MochiNavTab) => void;
  onLogout?: () => void;
}

export const NavbarAccountPopover: React.FC<NavbarAccountPopoverProps> = ({
  id,
  user,
  isOpen,
  triggerRef,
  onClose,
  onOpenProfile,
  onNavigateTab,
  onLogout
}) => {
  const { lang, setLang, t } = useI18n();
  const preference = useThemeStore((s) => s.preference);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);
  const sessionCount = useAccountSessionsStore((s) => s.sessions.length);
  const selfAvatar = useAvatarStore((s) => s.avatar);
  const [langExpanded, setLangExpanded] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setLangExpanded(false);
      return undefined;
    }
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const currentLang = SUPPORTED_LANGUAGES.find((item) => item.code === lang) || SUPPORTED_LANGUAGES[0];
  const modes: { id: MochiThemePreference; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dark', label: t.pages.themeDark, Icon: Moon },
    { id: 'light', label: t.pages.themeLight, Icon: Sun },
    { id: 'system', label: t.pages.themeSystem, Icon: Monitor }
  ];

  const go = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      id={id}
      ref={panelRef}
      aria-label={t.pages.navAccountMenu}
      className="mochi-modal-pop absolute end-0 top-full mt-2 w-72 rounded-2xl bg-[var(--mochi-elevated,var(--mochi-card))] border border-[color:var(--mochi-border-light)] shadow-2xl p-2.5 space-y-2.5 z-50 text-xs text-[color:var(--mochi-text)]"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[color:var(--mochi-border)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            name={user.displayName || user.username}
            avatarUrl={user.avatarUrl}
            avatarModel={selfAvatar}
            size="sm"
            online
          />
          <div className="min-w-0">
            <div className="font-bold text-[13px] truncate">{user.displayName || user.username}</div>
            <div className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">#{user.numericId}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => go(onOpenProfile)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--mochi-surface)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] font-semibold shrink-0 transition-colors"
        >
          <User className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))]" aria-hidden="true" />
          <span>{t.nav.profile}</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          {t.pages.appearance}
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--mochi-bg)] border border-[color:var(--mochi-border)]">
          {modes.map(({ id: modeId, label, Icon }) => {
            const active = preference === modeId;
            return (
              <button
                key={modeId}
                type="button"
                aria-pressed={active}
                onClick={() => setThemePreference(modeId)}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  active
                    ? 'mochi-btn-primary border-transparent'
                    : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <button
          type="button"
          aria-expanded={langExpanded}
          onClick={() => setLangExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[var(--mochi-bg)] border border-[color:var(--mochi-border)] hover:border-[color:var(--mochi-border-light)] transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
            <span className="font-semibold truncate">{currentLang.label}</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--mochi-surface)] text-[color:var(--mochi-text-muted)]">
              {currentLang.shortCode}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[color:var(--mochi-text-muted)] transition-mochi-ui duration-fast ease-mochi-out ${langExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>

        {langExpanded && (
          <div className="rounded-xl bg-[var(--mochi-bg)] border border-[color:var(--mochi-border)] p-1 space-y-0.5">
            {SUPPORTED_LANGUAGES.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setLang(item.code);
                    setLangExpanded(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-start transition-colors ${
                    active
                      ? 'bg-[color-mix(in_oklab,var(--mochi-blue)_16%,transparent)] text-[color:var(--mochi-text)] font-bold'
                      : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-surface)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-6 text-[10px] font-mono font-bold text-[color:var(--mochi-text-muted)] shrink-0">
                      {item.shortCode}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {active && (
                    <Check className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-0.5 pt-1.5 border-t border-[color:var(--mochi-border)]">
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('avatar'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-medium transition-colors text-start"
        >
          <Shirt className="w-4 h-4 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
          <span>{t.nav.avatar}</span>
        </button>
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('themes'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-medium transition-colors text-start"
        >
          <Palette className="w-4 h-4 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
          <span>{t.pages.themeStoreNav}</span>
        </button>
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('plus'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-medium text-amber-500 dark:text-amber-300 transition-colors text-start"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.nav.mochiPlus}</span>
        </button>
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('settings'))}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-medium transition-colors text-start"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-4 h-4 text-[color:var(--mochi-text-sub)] shrink-0" aria-hidden="true" />
            <span className="truncate">{t.nav.settings}</span>
          </span>
          {sessionCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--mochi-bg)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)]">
              {sessionCount}
            </span>
          )}
        </button>
        {onLogout && (
          <button
            type="button"
            onClick={() => go(onLogout)}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-rose-500/10 text-rose-500 dark:text-rose-400 font-semibold transition-colors text-start"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.nav.signOut}</span>
          </button>
        )}
      </div>
    </div>
  );
};
