// Active workspace switcher for the Studio Hub sidebar: personal account or a
// joined community group workspace. Selecting a group scopes Studio Hub work
// to that community's shared projects.

import React, { useState } from 'react';
import { ChevronDown, User as UserIcon, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { UserAvatar } from '../common/UserAvatar';
import type { SocialGroup } from '../../store/socialTypes';

export interface StudioHubWorkspaceSwitcherProps {
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  groups?: SocialGroup[];
  activeGroupId?: string | null;
  onSelectGroup: (groupId: string | null) => void;
  onOpenCommunity: () => void;
  onOpenAccount: () => void;
}

export const StudioHubWorkspaceSwitcher: React.FC<StudioHubWorkspaceSwitcherProps> = ({
  username,
  displayName,
  avatarUrl,
  groups = [],
  activeGroupId = null,
  onSelectGroup,
  onOpenCommunity,
  onOpenAccount
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;
  const label = activeGroup ? activeGroup.name : (displayName || username || t.team.communityPersonalProject);
  const subLabel = activeGroup
    ? `${activeGroup.members} ${t.pages.members}`
    : username
      ? `@${username}`
      : t.team.workspaceSwitcherLabel;

  const pick = (gid: string | null) => {
    setOpen(false);
    onSelectGroup(gid);
  };

  return (
    <div className="relative" data-testid="studio-workspace-switcher">
      <button
        type="button"
        data-testid="studio-workspace-switcher-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-studio-panel border border-studio-border hover:border-studio-accent/50 text-start transition-studio-transform duration-fast ease-studio-out"
      >
        {activeGroup ? (
          <span className="w-8 h-8 rounded-xl bg-studio-accent/15 text-studio-accent flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" aria-hidden="true" />
          </span>
        ) : (
          <UserAvatar name={label} avatarUrl={avatarUrl} size="sm" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-studio-muted truncate">
            {t.team.workspaceSwitcherLabel}
          </span>
          <span className="block text-[13px] font-bold text-studio-text truncate">{label}</span>
          <span className="block text-[11px] text-studio-muted truncate">{subLabel}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-studio-muted shrink-0 transition-studio-transform duration-fast ease-studio-out ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.team.workspaceSwitcherLabel}
          className="absolute z-30 mt-1.5 w-full rounded-xl bg-studio-panel border border-studio-border shadow-lg p-1.5 space-y-1"
        >
          <button
            type="button"
            role="option"
            aria-selected={!activeGroupId}
            onClick={() => pick(null)}
            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold transition-studio-transform duration-fast ease-studio-out ${
              !activeGroupId ? 'bg-studio-accent/15 text-studio-text' : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{displayName || username || t.team.communityPersonalProject}</span>
          </button>
          {groups.map((grp) => (
            <button
              key={grp.id}
              type="button"
              role="option"
              aria-selected={grp.id === activeGroupId}
              onClick={() => pick(grp.id)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold transition-studio-transform duration-fast ease-studio-out ${
                grp.id === activeGroupId ? 'bg-studio-accent/15 text-studio-text' : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{grp.name}</span>
              </span>
              <span className="text-[11px] text-studio-muted shrink-0">{grp.members} {t.pages.members}</span>
            </button>
          ))}
          <div className="pt-1 border-t border-studio-border/60 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenCommunity(); }}
              className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-studio-accent hover:bg-studio-card/70 transition-studio-transform duration-fast ease-studio-out"
            >
              {t.team.communityNavLabel}
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenAccount(); }}
              className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-studio-muted hover:text-studio-text hover:bg-studio-card/70 transition-studio-transform duration-fast ease-studio-out"
            >
              {t.team.accountSettingsNav}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
