// Mochi Top Navigation Bar: slim Modern Gaming Clean header with zero duplicate links
// when signed in, real wallet balance linking to top-up, and compact account trigger.

import React, { useId, useRef, useState } from 'react';
import { Search, Bell, PanelLeft, Plus, Shield, ChevronDown } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NavbarAccountPopover } from './NavbarAccountPopover';
import { UserProfile } from '../api/types';
import { canAccessAdminPortal } from '../api/admin';
import { EMPTY_ANNOUNCEMENTS } from '../store/socialTypes';
import { useSocialStore } from '../store/useSocialStore';
import { useAvatarStore } from '../store/useAvatarStore';
import { UserAvatar } from './common/UserAvatar';
import { BrandIcon, CoinIcon } from './common/CoinIcon';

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
  | 'plus'
  | 'topup';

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
  const selfAvatar = useAvatarStore((state) => state.avatar);
  const [searchDraft, setSearchDraft] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const accountBtnRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuId = useId();
  const isAdmin = canAccessAdminPortal(user);
  const coinBalance = user?.coins ?? 0;
  const unreadCount = announcements.filter((item) => !readNoticeIds.includes(item.id)).length;

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    onSearch?.(searchDraft.trim());
  };

  return (
    <header className="mochi-theme-topbar sticky top-0 z-40 h-14 backdrop-blur-xl border-b px-3 sm:px-4 flex items-center justify-between gap-3 transition-colors">
      <div className="flex items-center gap-x-2.5 shrink-0">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={t.nav.toggleSidebar}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors"
          >
            <PanelLeft className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          aria-current={activeTab === 'home' ? 'page' : undefined}
          onClick={() => onNavigateTab('home')}
          className="group flex items-center gap-x-2 select-none rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mochi-blue)]"
        >
          <BrandIcon className="w-8 h-8 rounded-[10px] shadow-sm transition-mochi-ui duration-fast ease-mochi-out group-hover:scale-[1.03]" />
          <span className="mochi-wordmark max-[380px]:sr-only text-[17px] tracking-wide text-[color:var(--mochi-text)] uppercase group-hover:text-[color:var(--mochi-blue-hover,var(--mochi-blue))] transition-colors">
            TONNAM
          </span>
          <span className="hidden sm:inline px-1.5 py-0.5 rounded-md text-[9px] font-bold tracking-wider uppercase bg-[color-mix(in_oklab,var(--mochi-blue)_14%,transparent)] border border-[color-mix(in_oklab,var(--mochi-blue)_30%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))]">
            BETA
          </span>
        </button>

        {!user && (
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-x-1 ps-2 text-[13px] font-semibold">
            {(['home', 'catalog', 'shop'] as const).map((tabId) => {
              const label =
                tabId === 'home'
                  ? t.nav.home
                  : tabId === 'catalog'
                    ? t.nav.charts
                    : t.nav.marketplace;
              const current = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => onNavigateTab(tabId)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    current
                      ? 'text-[color:var(--mochi-text)] bg-[var(--mochi-card)]'
                      : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}

        {user && isAdmin && (
          <button
            type="button"
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            onClick={() => onNavigateTab('admin')}
            className={`hidden md:inline-flex items-center gap-x-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
              activeTab === 'admin'
                ? 'bg-[color-mix(in_oklab,var(--mochi-blue)_20%,transparent)] border-[color-mix(in_oklab,var(--mochi-blue)_45%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))]'
                : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.admin.navLabel}</span>
          </button>
        )}
      </div>

      <form onSubmit={submitSearch} className="flex-1 max-w-md mx-2 hidden sm:block">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t.nav.search}
            aria-label={t.nav.search}
            className="w-full h-9 ps-10 pe-4 bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] hover:border-[color:var(--mochi-border-light)] focus:border-[color:var(--mochi-blue)] rounded-full text-[13px] text-[color:var(--mochi-text)] placeholder-[color:var(--mochi-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--mochi-glow-cyan)] transition-colors"
          />
        </div>
      </form>

      <div className="flex items-center gap-x-2 shrink-0 relative">
        {user ? (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('topup')}
              title={t.wallet.topupNav}
              className="h-8 flex items-center gap-x-1.5 ps-2 pe-2 rounded-full bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] hover:border-amber-500/45 text-xs font-mono font-bold text-[color:var(--mochi-text)] transition-colors cursor-pointer"
            >
              <CoinIcon className="w-4 h-4" />
              <span className="tabular-nums">{coinBalance.toLocaleString()}</span>
              <span className="max-sm:hidden w-4 h-4 rounded-full bg-amber-500/15 text-amber-500 dark:text-amber-300 inline-flex items-center justify-center">
                <Plus className="w-2.5 h-2.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('news')}
              aria-label={t.nav.notifications}
              title={t.nav.notifications}
              className="relative w-9 h-9 inline-flex items-center justify-center rounded-xl text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors"
            >
              <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="mochi-btn-primary absolute top-1 end-1 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center">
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
              className="h-9 flex items-center gap-x-2 px-1 sm:pe-2.5 rounded-full border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] hover:bg-[var(--mochi-card)] hover:border-[color:var(--mochi-border-light)] transition-colors text-start"
            >
              <UserAvatar
                name={user.displayName || user.username}
                avatarUrl={user.avatarUrl}
                avatarModel={selfAvatar}
                size="xs"
                online
              />
              <span className="hidden lg:inline text-[13px] font-semibold truncate max-w-[110px] text-[color:var(--mochi-text)]">
                {user.displayName || user.username}
              </span>
              <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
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
              className="mochi-btn-primary h-9 px-4 rounded-xl text-[13px] font-bold tracking-wide"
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
