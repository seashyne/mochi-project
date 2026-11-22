// Mochi left navigation sidebar & sleek full-screen in-game overlay drawer
// Organizes every portal section into clear high-contrast categories with profile wallet card and quick actions

import React, { Suspense, useEffect, useState } from 'react';
import { User, Shirt, Shield, LogOut } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { UserProfile } from '../api/types';
import { canAccessAdminPortal } from '../api/admin';
import { useSocialStore } from '../store/useSocialStore';
import { buildSidebarGroups } from './sidebarSections';
import { SidebarHeader } from './SidebarHeader';

// The avatar editor pulls in three.js, so it only loads when the user opens it.
const AvatarEditorModal = React.lazy(() =>
  import('./avatar/AvatarEditorModal').then((m) => ({ default: m.AvatarEditorModal }))
);

export interface SidebarProps {
  user: UserProfile;
  isOpen: boolean;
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

  useEffect(() => {
    if (!overlay || !isOpen || isAvatarEditorOpen || !onClose) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay, isOpen, isAvatarEditorOpen, onClose]);

  if (!isOpen) return null;

  const groups = buildSidebarGroups(t, { friends: friends.length, unreadThreads });

  const itemClass = (id: string, highlight?: 'plus') => {
    const active = activeSection === id;
    if (overlay) {
      if (active) {
        return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-bold bg-white/15 text-white border border-white/30 shadow-md transition-all';
      }
      if (highlight === 'plus') {
        return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-semibold text-amber-300 hover:text-amber-200 hover:bg-amber-400/15 border border-transparent transition-all';
      }
      return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-semibold text-slate-200 hover:text-white hover:bg-white/10 border border-transparent transition-all';
    }
    if (active) {
      return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-bold bg-[var(--mochi-card)] text-[color:var(--mochi-text)] border border-[color:var(--mochi-blue)] shadow-sm transition-all';
    }
    if (highlight === 'plus') {
      return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 border border-transparent transition-all';
    }
    return 'group relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-semibold text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] border border-transparent transition-all';
  };

  const iconBoxClass = (id: string, highlight?: 'plus') => {
    const active = activeSection === id;
    if (active) {
      return overlay
        ? 'w-8 h-8 rounded-xl bg-white/15 mochi-hud-accent-text flex items-center justify-center shrink-0'
        : 'w-8 h-8 rounded-xl mochi-btn-primary flex items-center justify-center shrink-0';
    }
    if (highlight === 'plus') {
      return `w-8 h-8 rounded-xl bg-amber-400/20 flex items-center justify-center shrink-0 ${
        overlay ? 'text-amber-300' : 'text-amber-600 dark:text-amber-300'
      }`;
    }
    return overlay
      ? 'w-8 h-8 rounded-xl bg-white/10 text-slate-200 group-hover:bg-white/15 group-hover:text-white flex items-center justify-center shrink-0 transition-colors'
      : 'w-8 h-8 rounded-xl bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] group-hover:text-[color:var(--mochi-blue)] flex items-center justify-center shrink-0 transition-colors';
  };

  const groupHeadingClass = overlay
    ? 'px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400'
    : 'px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[color:var(--mochi-text-muted)]';

  const asideClass = overlay
    ? 'mochi-player-sidebar-drawer mochi-drawer-enter mochi-sidebar-scroll fixed inset-y-0 start-0 z-50 flex flex-col justify-between overflow-y-auto select-none'
    : 'mochi-sidebar-portal mochi-sidebar-scroll shrink-0 h-full overflow-y-auto flex flex-col justify-between p-3.5 select-none transition-colors';

  return (
    <>
      {overlay && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="mochi-player-sidebar-backdrop fixed inset-0 z-40"
        />
      )}
      <aside className={asideClass}>
        <div className="space-y-4">
          <SidebarHeader
            user={user}
            isAdmin={isAdmin}
            overlay={overlay}
            onOpenProfile={onOpenProfile}
            onClose={onClose}
            onOpenGameSettings={onOpenGameSettings}
            onLeaveGame={onLeaveGame}
          />

          {/* Categorized Navigation Groups */}
          <nav className="space-y-4" aria-label={t.pages.playerMenu}>
            {groups.map((group) => (
              <div key={group.id} className="space-y-1">
                <div className={groupHeadingClass}>{group.title}</div>

                {group.id === 'economy' && (
                  <button
                    type="button"
                    onClick={() => setIsAvatarEditorOpen(true)}
                    className={itemClass('avatar')}
                  >
                    <span className="flex items-center gap-x-3">
                      <span className={iconBoxClass('avatar')}>
                        <Shirt className="w-[18px] h-[18px]" aria-hidden="true" />
                      </span>
                      <span>{t.nav.avatar}</span>
                    </span>
                  </button>
                )}

                {group.id === 'account' && (
                  <>
                    <button type="button" onClick={() => onOpenProfile()} className={itemClass('profile')}>
                      <span className="flex items-center gap-x-3">
                        <span className={iconBoxClass('profile')}>
                          <User className="w-[18px] h-[18px]" aria-hidden="true" />
                        </span>
                        <span>{t.nav.profile}</span>
                      </span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onSelectSection('admin')}
                        className={itemClass('admin')}
                      >
                        <span className="flex items-center gap-x-3">
                          <span className="w-8 h-8 rounded-xl bg-[#6f9ef5]/20 text-[#6f9ef5] flex items-center justify-center shrink-0">
                            <Shield className="w-[18px] h-[18px]" aria-hidden="true" />
                          </span>
                          <span>{t.admin.navLabel}</span>
                        </span>
                      </button>
                    )}
                  </>
                )}

                {group.items.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => onSelectSection(section.id)}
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
                      <span className={iconBoxClass(section.id, section.highlight)}>
                        <section.Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                      </span>
                      <span className="truncate">{section.label}</span>
                    </span>
                    {Boolean(section.badge) && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                          section.id === 'messages'
                            ? overlay
                              ? 'bg-white/15 mochi-hud-accent-text'
                              : 'mochi-btn-primary'
                            : overlay
                              ? 'bg-white/15 text-slate-100'
                              : 'bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)]'
                        }`}
                      >
                        {section.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </div>

        {/* Sign Out Footer */}
        <div className={`pt-3 mt-4 border-t ${overlay ? 'border-white/15' : 'border-[color:var(--mochi-border)]'}`}>
          <button
            type="button"
            onClick={onLogout}
            className={`w-full flex items-center gap-x-3 px-3 py-2.5 rounded-xl text-[13.5px] font-bold transition-colors ${
              overlay ? 'text-rose-300 hover:bg-rose-500/20' : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
            }`}
          >
            <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0">
              <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span>{t.nav.signOut}</span>
          </button>
        </div>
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
