// Mochi Top Navigation Bar with Compact 3-Control Account Cluster, Primary Nav, and Search

import React, { useId, useRef, useState } from 'react';
import { Search, Bell, Coins, Menu, Shield, ChevronDown } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NavbarAccountPopover } from './NavbarAccountPopover';
import { UserProfile } from '../api/types';
import { canAccessAdminPortal } from '../api/admin';
import { EMPTY_ANNOUNCEMENTS } from '../store/socialTypes';
import { useSocialStore } from '../store/useSocialStore';
import { UserAvatar } from './common/UserAvatar';

export type MochiNavTab =
  | 'home'
  | 'player'
  | 'studio'
  | 'catalog'
  | 'avatar'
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
  onLogout?: () => void;
  onSearch?: (query: string) => void;
  activeTab: MochiNavTab;
}

export const MochiNavbar: React.FC<MochiNavbarProps> = ({
  user,
  onOpenAuth,
  onOpenProfile,
  onToggleSidebar,
  onNavigateTab,
  onLogout,
  onSearch,
  activeTab
}) => {
  const { t } = useI18n();
  const readNoticeIds = useSocialStore((state) => state.readNoticeIds);
  const announcements = useSocialStore((state) => state.announcements ?? EMPTY_ANNOUNCEMENTS);
  const [searchDraft, setSearchDraft] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const accountBtnRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuId = useId();
  const isAdmin = canAccessAdminPortal(user);
  const coinBalance = user?.coins ?? 100;
  const unreadCount = announcements.filter((item) => !readNoticeIds.includes(item.id)).length;

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    onSearch?.(searchDraft.trim());
  };

  return (
    <header className="mochi-theme-topbar sticky top-0 z-40 backdrop-blur-xl border-b px-4 py-2 flex items-center justify-between gap-3 transition-colors">
      <div className="flex items-center gap-x-3 shrink-0">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={t.nav.toggleSidebar}
            className="p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateTab('home')}
          className="group flex items-center gap-x-2 select-none"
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

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-x-1 ps-2 text-xs font-bold">
          {(['home', 'catalog', 'shop', 'studio'] as const).map((tabId) => {
            const label =
              tabId === 'home'
                ? t.nav.home
                : tabId === 'catalog'
                  ? t.nav.charts
                  : tabId === 'shop'
                    ? t.nav.marketplace
                    : t.nav.create;
            const current = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                aria-current={current ? 'page' : undefined}
                onClick={() => onNavigateTab(tabId)}
                className={`px-3 py-1.5 rounded-xl border transition-colors ${
                  current
                    ? 'text-[color:var(--mochi-text)] bg-[var(--mochi-card)] border-[color:var(--mochi-blue)]'
                    : 'border-transparent text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
                }`}
              >
                {label}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              onClick={() => onNavigateTab('admin')}
              className={`inline-flex items-center gap-x-1.5 px-3 py-1.5 rounded-xl border transition-colors ${
                activeTab === 'admin'
                  ? 'bg-[#00a2ff]/20 border-[#00a2ff]/40 text-[#00a2ff]'
                  : 'border-[#00a2ff]/20 bg-[#00a2ff]/5 text-sky-500 dark:text-sky-300 hover:bg-[#00a2ff]/15'
              }`}
            >
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.admin.navLabel}</span>
            </button>
          )}
        </nav>
      </div>

      <form onSubmit={submitSearch} className="flex-1 max-w-md mx-2 hidden sm:block">
        <div className="relative">
          <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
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

      <div className="flex items-center gap-x-2 shrink-0 relative">
        {user ? (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('shop')}
              title={t.pages.shopWalletBtn}
              className="flex items-center gap-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-xs font-mono font-bold text-amber-600 dark:text-amber-300 shadow-sm hover:border-amber-500/50 transition-colors cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
              <span className="tabular-nums">{coinBalance.toLocaleString()}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('news')}
              aria-label={t.nav.notifications}
              title={t.nav.notifications}
              className="relative p-1.5 text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] rounded-lg hover:bg-[var(--mochi-card)] transition-colors"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="mochi-btn-primary absolute -top-0.5 -end-0.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              ref={accountBtnRef}
              type="button"
              aria-expanded={accountOpen}
              aria-controls={accountMenuId}
              aria-label={t.pages.navAccountMenu}
              onClick={() => setAccountOpen((open) => !open)}
              className="flex items-center gap-x-2 ps-1 pe-2 py-1 rounded-full border border-[color:var(--mochi-border)] bg-[var(--mochi-card)] hover:border-[color:var(--mochi-blue)] transition-colors text-start"
            >
              <UserAvatar
                name={user.displayName || user.username}
                avatarUrl={user.avatarUrl}
                size="xs"
                online
              />
              <span className="hidden lg:inline text-xs font-bold truncate max-w-[100px] text-[color:var(--mochi-text)]">
                {user.displayName || user.username}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
            </button>

            <NavbarAccountPopover
              id={accountMenuId}
              user={user}
              isOpen={accountOpen}
              triggerRef={accountBtnRef}
              onClose={() => setAccountOpen(false)}
              onOpenProfile={onOpenProfile}
              onNavigateTab={onNavigateTab}
              onLogout={onLogout}
            />
          </>
        ) : (
          <>
            <LanguageSwitcher />
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-1.5 bg-[#241f33] text-[#faf4e8] dark:bg-[#f4ede1] dark:text-[#241f33] hover:bg-[#3a3350] dark:hover:bg-white rounded-xl text-xs font-bold tracking-wide transition-colors"
            >
              {t.nav.signIn}
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default MochiNavbar;
