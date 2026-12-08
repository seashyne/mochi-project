// Compact right-corner Account & Preferences Popover for MochiNavbar.
// Consolidates Profile, System/Dark/Light theme toggle, Language picker, Theme Store, Settings, and Sign Out.

import React, { useEffect, useRef } from 'react';
import { LogOut, Monitor, Moon, Palette, Settings, Sparkles, Sun, User } from 'lucide-react';
import { UserProfile } from '../api/types';
import { useI18n } from '../i18n/context';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { useThemeStore, type MochiThemePreference } from '../store/useThemeStore';
import type { MochiNavTab } from './MochiNavbar';
import { UserAvatar } from './common/UserAvatar';
import { AccountSessionsStrip } from './common/AccountSessionsStrip';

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
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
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
      className="absolute end-0 top-full mt-2 w-72 rounded-2xl bg-[var(--mochi-card)] border border-[color:var(--mochi-border-light)] shadow-2xl p-3 space-y-2.5 z-50 text-xs text-[color:var(--mochi-text)]"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--mochi-border)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            name={user.displayName || user.username}
            avatarUrl={user.avatarUrl}
            size="sm"
            online
          />
          <div className="min-w-0">
            <div className="font-extrabold truncate">{user.displayName || user.username}</div>
            <div className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">#{user.numericId}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => go(onOpenProfile)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--mochi-surface)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] font-bold shrink-0 transition-colors"
        >
          <User className="w-3.5 h-3.5 text-[color:var(--mochi-blue)]" aria-hidden="true" />
          <span>{t.nav.profile}</span>
        </button>
      </div>

      <AccountSessionsStrip compact />

      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          {t.pages.appearance}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {modes.map(({ id: modeId, label, Icon }) => {
            const active = preference === modeId;
            return (
              <button
                key={modeId}
                type="button"
                aria-pressed={active}
                onClick={() => setThemePreference(modeId)}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                  active
                    ? 'mochi-btn-primary border-transparent'
                    : 'bg-[var(--mochi-surface)] border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          {t.pages.navLangLabel}
        </div>
        <div className="grid grid-cols-5 gap-1">
          {SUPPORTED_LANGUAGES.map((item) => {
            const active = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(item.code)}
                className={`py-1 rounded-lg border text-[11px] font-mono font-bold transition-colors ${
                  active
                    ? 'bg-[var(--mochi-surface)] border-[color:var(--mochi-blue)] text-[color:var(--mochi-blue)]'
                    : 'border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                }`}
              >
                {item.shortCode}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1 pt-1 border-t border-[color:var(--mochi-border)]">
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('themes'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-semibold transition-colors text-start"
        >
          <Palette className="w-4 h-4 text-[color:var(--mochi-blue)] shrink-0" aria-hidden="true" />
          <span>{t.pages.themeStoreNav}</span>
        </button>
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('plus'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-semibold text-amber-500 dark:text-amber-300 transition-colors text-start"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.nav.mochiPlus}</span>
        </button>
        <button
          type="button"
          onClick={() => go(() => onNavigateTab('settings'))}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--mochi-surface)] font-semibold transition-colors text-start"
        >
          <Settings className="w-4 h-4 text-[color:var(--mochi-text-sub)] shrink-0" aria-hidden="true" />
          <span>{t.nav.settings}</span>
        </button>
        {onLogout && (
          <button
            type="button"
            onClick={() => go(onLogout)}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-rose-500/10 text-rose-500 dark:text-rose-400 font-bold transition-colors text-start"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.nav.signOut}</span>
          </button>
        )}
      </div>
    </div>
  );
};
