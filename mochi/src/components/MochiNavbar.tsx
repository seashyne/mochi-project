// Mochi Top Navigation Bar with Dark Glassmorphism, Brand Mark, Coin Pill, and Admin RBAC Tab

import React, { useState } from 'react';
import { Search, Bell, Settings, Coins, Menu, Shield, Sun, Moon, Palette } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { LanguageSwitcher } from './LanguageSwitcher';
import { UserProfile } from '../api/types';
import { canAccessAdminPortal } from '../api/admin';
import { useThemeStore } from '../store/useThemeStore';
import { EMPTY_ANNOUNCEMENTS } from '../store/socialTypes';
import { useSocialStore } from '../store/useSocialStore';

export type MochiNavTab =
  | 'home'
  | 'player'
  | 'studio'
  | 'catalog'
  | 'game'
  | 'shop'
  | 'themes'
  | 'admin'
  | 'friends'
  | 'messages'
  | 'inventory'
  | 'trade'
  | 'groups'
  | 'news'
  | 'profile'
  | 'settings'
  | 'download'
  | 'plus';

export interface MochiNavbarProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onToggleSidebar: () => void;
  onNavigateTab: (tab: MochiNavTab) => void;
  onSearch?: (query: string) => void;
  activeTab: MochiNavTab;
}

// Primary top navigation shell with multi-language switcher, coin balance, and admin entry point
export const MochiNavbar: React.FC<MochiNavbarProps> = ({
  user,
  onOpenAuth,
  onOpenProfile,
  onToggleSidebar,
  onNavigateTab,
  onSearch,
  activeTab
}) => {
  const { t } = useI18n();
  const { theme, toggleTheme } = useThemeStore();
  const readNoticeIds = useSocialStore((state) => state.readNoticeIds);
  const announcements = useSocialStore((state) => state.announcements ?? EMPTY_ANNOUNCEMENTS);
  const [searchDraft, setSearchDraft] = useState('');
  const isAdmin = canAccessAdminPortal(user);
  const coinBalance = user?.coins ?? 100;
  const unreadCount = announcements.filter((item) => !readNoticeIds.includes(item.id)).length;

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    onSearch?.(searchDraft.trim());
  };

  return (
    <header className="mochi-theme-topbar sticky top-0 z-40 backdrop-blur-xl border-b px-4 py-2.5 flex items-center justify-between transition-colors">
      {/* Left: Sidebar Toggle, Geometric Brand Emblem, and Primary Nav Tabs */}
      <div className="flex items-center gap-x-3.5">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={t.nav.toggleSidebar}
            className="p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateTab('home')}
          className="group flex items-center gap-x-2.5 select-none"
        >
          <span className="w-8 h-8 rounded-[11px] bg-[#d9536f] border border-[#d9536f] flex items-center justify-center transition-colors group-hover:bg-[#c94763]">
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 text-[#fff6e7]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 4.5c4.2 0 7.5 3 7.5 7S16.2 20 12 20s-7.5-4.5-7.5-8.5 3.3-7 7.5-7Z" />
              <circle cx="9.3" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="14.7" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
              <path d="M10.4 14.4c.5.6 1 .9 1.6.9s1.1-.3 1.6-.9" />
            </svg>
          </span>
          <span className="mochi-wordmark text-lg text-[color:var(--mochi-text)] uppercase group-hover:text-[#d9536f] transition-colors">
            MOCHI
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-x-1 ps-2 text-xs font-semibold">
          {(['home', 'catalog', 'shop', 'studio'] as const).map((tabId) => {
            const label =
              tabId === 'home'
                ? t.nav.home
                : tabId === 'catalog'
                  ? t.nav.charts
                  : tabId === 'shop'
                    ? t.nav.marketplace
                    : t.nav.create;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => onNavigateTab(tabId)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  activeTab === tabId
                    ? 'text-[color:var(--mochi-text)] bg-[var(--mochi-card)] border border-[color:var(--mochi-border-light)]'
                    : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
                }`}
              >
                {label}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigateTab('admin')}
              className={`inline-flex items-center gap-x-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
                activeTab === 'admin'
                  ? 'bg-[#00a2ff]/20 border-[#00a2ff]/40 text-[#00a2ff]'
                  : 'border-[#00a2ff]/20 bg-[#00a2ff]/5 text-sky-300 hover:bg-[#00a2ff]/15 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{t.admin.navLabel}</span>
            </button>
          )}
        </nav>
      </div>

      {/* Middle: Global Discovery Search Bar */}
      <form onSubmit={submitSearch} className="flex-1 max-w-md mx-4 hidden sm:block">
        <div className="relative">
          <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t.nav.search}
            aria-label={t.nav.search}
            className="w-full ps-9 pe-4 py-1.5 bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] focus:border-[color:var(--mochi-blue)] rounded-xl text-xs text-[color:var(--mochi-text)] placeholder-[color:var(--mochi-text-muted)] focus:outline-none transition-colors"
          />
        </div>
      </form>

      {/* Right: Language Switcher, Theme Toggle, Coin Pill, and Account Controls */}
      <div className="flex items-center gap-x-2.5">
        <LanguageSwitcher />

        <button
          type="button"
          onClick={() => onNavigateTab('themes')}
          aria-label={t.pages.themeStoreNav}
          title={t.pages.themeStoreNav}
          className={`p-1.5 rounded-lg transition-colors ${
            activeTab === 'themes'
              ? 'mochi-btn-primary'
              : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
          }`}
        >
          <Palette className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-[color:var(--mochi-blue)]" />}
        </button>

        {user ? (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('shop')}
              title="Mochi Coins Wallet"
              className="flex items-center gap-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-xs font-mono font-bold text-amber-600 dark:text-amber-300 shadow-sm hover:border-amber-500/50 transition-colors cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>{coinBalance.toLocaleString()}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('news')}
              aria-label={t.nav.notifications}
              title={t.nav.notifications}
              className="relative p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="mochi-btn-primary absolute -top-0.5 -end-0.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              aria-label={t.nav.settings}
              title={t.nav.settings}
              className="p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              className="flex items-center gap-x-2 ps-1 group text-start"
            >
              <div className="mochi-btn-primary w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs border border-white/20 group-hover:brightness-110 transition-all">
                {user.displayName?.[0]?.toUpperCase() || user.username[0]?.toUpperCase()}
              </div>
              <span className="hidden lg:inline text-xs font-bold font-mono text-[color:var(--mochi-text-sub)] group-hover:text-[color:var(--mochi-blue)] transition-colors">
                #{user.numericId}
              </span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-1.5 bg-[#241f33] text-[#faf4e8] dark:bg-[#f4ede1] dark:text-[#241f33] hover:bg-[#3a3350] dark:hover:bg-white rounded-xl text-xs font-bold tracking-wide transition-colors"
          >
            {t.nav.signIn}
          </button>
        )}
      </div>
    </header>
  );
};

export default MochiNavbar;
