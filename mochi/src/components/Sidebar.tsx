// Mochi left navigation sidebar & full-screen in-game overlay drawer.
// Portal mode renders a clean flat Modern Gaming rail (no nested icon-box soup,
// zero duplicated Sign Out) with collapsible More disclosure and mobile backdrop.

import React, { Suspense, useEffect, useState } from 'react';
import { ChevronDown, MoreHorizontal, User, Shirt, Shield, LogOut, Settings, X } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { UserProfile } from '../api/types';
import { canAccessAdminPortal } from '../api/admin';
import { useSocialStore } from '../store/useSocialStore';
import {
  buildPortalCoreItems,
  buildPortalMoreItems,
  buildSidebarGroups,
  type SidebarNavItem
} from './sidebarSections';
import { SidebarHeader } from './SidebarHeader';
import { SidebarCollapsedRail } from './SidebarCollapsedRail';
import { isMobileNavViewport } from '../hooks/useResponsiveSidebar';

const AvatarEditorModal = React.lazy(() =>
  import('./avatar/AvatarEditorModal').then((m) => ({ default: m.AvatarEditorModal }))
);

export interface SidebarProps {
  user: UserProfile;
  isOpen: boolean;
  collapsible?: boolean;
  activeSection: string;
  onSelectSection: (section: string) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  overlay?: boolean;
  onClose?: () => void;
  onOpenGameSettings?: () => void;
  onLeaveGame?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  isOpen,
  collapsible = false,
  activeSection,
  onSelectSection,
  onOpenProfile,
  onLogout,
  overlay = false,
  onClose,
  onOpenGameSettings,
  onLeaveGame
}) => {
  const { t } = useI18n();
  const isAdmin = canAccessAdminPortal(user);
  const [isAvatarEditorOpen, setIsAvatarEditorOpen] = useState(false);
  const friends = useSocialStore((state) => state.friends);
  const threads = useSocialStore((state) => state.threads);
  const unreadThreads = threads.reduce((total, thread) => total + thread.unread, 0);

  const moreItems = buildPortalMoreItems(t, isAdmin);
  const activeInMore = moreItems.some((item) => item.id === activeSection);
  const [moreOpen, setMoreOpen] = useState<boolean>(activeInMore);

  useEffect(() => {
    if (activeInMore) setMoreOpen(true);
  }, [activeInMore]);

  useEffect(() => {
    if ((!overlay && !isMobileNavViewport()) || !isOpen || isAvatarEditorOpen || !onClose) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay, isOpen, isAvatarEditorOpen, onClose]);

  const coreItems = buildPortalCoreItems(t, { friends: friends.length, unreadThreads });
  const groups = buildSidebarGroups(t, { friends: friends.length, unreadThreads });

  if (!isOpen) {
    if (!collapsible || overlay) return null;
    return (
      <>
        <nav className="portal-dock" aria-label={t.pages.playerMenu}>
          {coreItems.filter(item => !['shop', 'studio'].includes(item.id)).map(item => (
            <button key={item.id} type="button" onClick={() => onSelectSection(item.id)}
              aria-current={activeSection === item.id ? 'page' : undefined}>
              <item.Icon size={22} aria-hidden="true" />
              <span>{item.label}</span>
              {item.id === 'messages' && unreadThreads > 0 && <b>{unreadThreads}</b>}
            </button>
          ))}
        </nav>
        <SidebarCollapsedRail
          label={t.pages.playerMenu}
          items={coreItems}
          moreItems={moreItems}
          settingsLabel={t.nav.settings}
          activeSection={activeSection}
          onSelectSection={onSelectSection}
        />
      </>
    );
  }

  const itemClass = (id: string, highlight?: 'plus' | 'studio') => {
    const active = activeSection === id;
    if (overlay) {
      if (active) return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold mochi-hud-text bg-[color:var(--player-active)] border border-[color:var(--player-hud-border)] transition-colors';
      if (highlight === 'plus') return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-400/15 border border-transparent transition-colors';
      return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium mochi-hud-text-sub hover:mochi-hud-text mochi-hud-hover border border-transparent transition-colors';
    }
    if (active) return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold bg-[var(--mochi-card)] text-[color:var(--mochi-text)] transition-colors';
    if (highlight === 'plus') return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 transition-colors';
    return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors';
  };

  const iconClass = (id: string, highlight?: 'plus' | 'studio') => {
    const active = activeSection === id;
    if (active) return overlay ? 'w-[18px] h-[18px] shrink-0 text-[var(--mochi-hud-accent)]' : 'w-[18px] h-[18px] shrink-0 text-[color:var(--mochi-blue-hover,var(--mochi-blue))]';
    if (highlight === 'plus') return overlay ? 'w-[18px] h-[18px] shrink-0 text-amber-300' : 'w-[18px] h-[18px] shrink-0 text-amber-500 dark:text-amber-300';
    return overlay
      ? 'w-[18px] h-[18px] shrink-0 mochi-hud-text-sub group-hover:mochi-hud-accent-text transition-colors'
      : 'w-[18px] h-[18px] shrink-0 text-[color:var(--mochi-text-muted)] group-hover:text-[color:var(--mochi-text)] transition-colors';
  };

  const renderBadge = (section: SidebarNavItem) => {
    if (!section.badge) return null;
    return (
      <span
        className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-mono font-bold inline-flex items-center justify-center ${
          section.id === 'messages'
            ? overlay
              ? 'bg-white/15 mochi-hud-accent-text'
              : 'mochi-btn-primary'
            : overlay
              ? 'bg-[color:var(--player-hover)] mochi-hud-text'
              : 'bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)]'
        }`}
      >
        {section.badge}
      </span>
    );
  };

  const renderNavItem = (section: SidebarNavItem, onClick?: () => void) => (
    <button
      key={section.id}
      type="button"
      aria-current={activeSection === section.id ? 'page' : undefined}
      onClick={() => {
        if (onClick) onClick();
        else onSelectSection(section.id);
        if (!overlay && isMobileNavViewport()) onClose?.();
      }}
      data-section={section.id}
      className={itemClass(section.id, section.highlight)}
    >
      {activeSection === section.id && (
        <span
          aria-hidden="true"
          className={`absolute start-0 top-2 bottom-2 w-[3px] rounded-full ${
            overlay ? 'bg-[var(--mochi-hud-accent)]' : 'bg-[var(--mochi-blue)]'
          }`}
        />
      )}
      <span className="flex items-center gap-x-3 min-w-0">
        <section.Icon className={iconClass(section.id, section.highlight)} aria-hidden="true" />
        <span className="truncate">{section.label}</span>
      </span>
      {renderBadge(section)}
    </button>
  );

  const asideClass = overlay
    ? 'mochi-player-sidebar-drawer mochi-drawer-enter mochi-sidebar-scroll fixed inset-y-0 start-0 z-50 flex flex-col justify-between overflow-y-auto select-none'
    : 'mochi-sidebar-portal mochi-sidebar-scroll shrink-0 h-full overflow-y-auto flex flex-col justify-between px-2.5 py-3 select-none transition-colors';

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`mochi-player-sidebar-backdrop fixed inset-0 z-40 ${overlay ? '' : 'md:hidden'}`}
      />
      <aside className={asideClass}>
        <div className="space-y-3">
          {!overlay && <button type="button" onClick={onClose} aria-label={t.pages.close}
            className="md:hidden ms-auto p-3 flex"><X size={20} /></button>}
          {overlay && (
            <SidebarHeader
              user={user}
              isAdmin={isAdmin}
              overlay={overlay}
              onOpenProfile={onOpenProfile}
              onClose={onClose}
              onOpenGameSettings={onOpenGameSettings}
              onLeaveGame={onLeaveGame}
            />
          )}

          {!overlay ? (
            <nav className="space-y-0.5" aria-label={t.pages.playerMenu}>
              {coreItems.map((item) => renderNavItem(item))}

              <div className="pt-2 mt-2 border-t border-[color:var(--mochi-border)] space-y-0.5">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen((open) => !open)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors"
                >
                  <span className="flex items-center gap-x-3">
                    <MoreHorizontal className="w-[18px] h-[18px] text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
                    <span>{t.pages.navMoreLabel}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[color:var(--mochi-text-muted)] transition-mochi-ui duration-fast ease-mochi-out ${moreOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {moreOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {moreItems.map((item) =>
                      renderNavItem(item, item.id === 'profile' ? onOpenProfile : undefined)
                    )}
                  </div>
                )}
              </div>
            </nav>
          ) : (
            <nav className="space-y-4" aria-label={t.pages.playerMenu}>
              {groups.map((group) => (
                <div key={group.id} className="space-y-0.5">
                  <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.1em] mochi-hud-text-sub">
                    {group.title}
                  </div>
                  {group.id === 'economy' && (
                    <button type="button" onClick={() => setIsAvatarEditorOpen(true)} className={itemClass('avatar')}>
                      <span className="flex items-center gap-x-3">
                        <Shirt className={iconClass('avatar')} aria-hidden="true" />
                        <span>{t.nav.avatar}</span>
                      </span>
                    </button>
                  )}
                  {group.id === 'account' && (
                    <>
                      <button type="button" onClick={() => onOpenProfile()} className={itemClass('profile')}>
                        <span className="flex items-center gap-x-3">
                          <User className={iconClass('profile')} aria-hidden="true" />
                          <span>{t.nav.profile}</span>
                        </span>
                      </button>
                      {isAdmin && (
                        <button type="button" onClick={() => onSelectSection('admin')} className={itemClass('admin')}>
                          <span className="flex items-center gap-x-3">
                            <Shield className={iconClass('admin')} aria-hidden="true" />
                            <span>{t.admin.navLabel}</span>
                          </span>
                        </button>
                      )}
                    </>
                  )}
                  {group.items.map((section) => renderNavItem(section))}
                </div>
              ))}
            </nav>
          )}
        </div>

        {!overlay && <div className="portal-settings">{renderNavItem({ id: 'settings', label: t.nav.settings, Icon: Settings })}</div>}
        {overlay && (
          <div className="pt-2.5 mt-3 border-t border-white/15">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-x-3 px-3 py-2 rounded-xl text-[13px] font-semibold text-rose-800 dark:text-rose-300 hover:bg-rose-500/20 transition-colors"
            >
              <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span>{t.nav.signOut}</span>
            </button>
          </div>
        )}
      </aside>
      {isAvatarEditorOpen && (
        <Suspense fallback={null}>
          <AvatarEditorModal isOpen={isAvatarEditorOpen} onClose={() => setIsAvatarEditorOpen(false)} />
        </Suspense>
      )}
    </>
  );
};

export default Sidebar;
