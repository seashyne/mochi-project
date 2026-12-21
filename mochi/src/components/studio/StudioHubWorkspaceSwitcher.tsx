// Personal vs Community Group workspace switcher for the Studio Hub sidebar.
// Lets creators switch cleanly between Personal mode and Community Group mode,
// pick any joined group, or jump straight into creating their first group.

import React, { useState } from 'react';
import { Check, ChevronDown, Plus, User as UserIcon, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { UserAvatar } from '../common/UserAvatar';
import type { SocialGroup } from '../../store/socialTypes';

export type StudioWorkspaceMode = 'personal' | 'group';

export interface StudioHubWorkspaceSwitcherProps {
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  groups?: SocialGroup[];
  workspaceMode?: StudioWorkspaceMode;
  activeGroupId?: string | null;
  onSelectMode?: (mode: StudioWorkspaceMode) => void;
  onSelectGroup: (groupId: string | null) => void;
  onOpenCommunity: () => void;
  onOpenAccount: () => void;
}

export const StudioHubWorkspaceSwitcher: React.FC<StudioHubWorkspaceSwitcherProps> = ({
  username,
  displayName,
  avatarUrl,
  groups = [],
  workspaceMode,
  activeGroupId = null,
  onSelectMode,
  onSelectGroup,
  onOpenCommunity,
  onOpenAccount
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const effectiveMode: StudioWorkspaceMode = workspaceMode ?? (activeGroupId ? 'group' : 'personal');
  const activeGroup = effectiveMode === 'group' ? (groups.find((g) => g.id === activeGroupId) ?? null) : null;
  const personalName = displayName || username || t.team.communityPersonalProject;
  const label = effectiveMode === 'group'
    ? (activeGroup ? activeGroup.name : t.team.communityNavLabel)
    : personalName;
  const subLabel = effectiveMode === 'group'
    ? activeGroup
      ? `${activeGroup.members} ${t.pages.members}`
      : t.team.communityCreateGroupBtn
    : username
      ? `@${username}`
      : t.team.communityPersonalProject;

  const pickPersonal = () => {
    setOpen(false);
    onSelectMode?.('personal');
    onSelectGroup(null);
  };

  const pickGroup = (gid: string) => {
    setOpen(false);
    onSelectMode?.('group');
    onSelectGroup(gid);
  };

  return (
    <div className="relative space-y-2" data-testid="studio-workspace-switcher">
      {/* Crisp 2-way Personal / Group mode toggle */}
      <div
        role="tablist"
        aria-label={t.team.workspaceSwitcherLabel}
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-studio-bg border border-studio-border/80"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveMode === 'personal'}
          data-testid="workspace-mode-personal"
          onClick={pickPersonal}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-studio-transform duration-fast ease-studio-out ${
            effectiveMode === 'personal'
              ? 'bg-studio-accent text-studio-on-accent shadow-sm'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
          }`}
        >
          <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t.team.communityPersonalProject}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveMode === 'group'}
          data-testid="workspace-mode-group"
          onClick={() => {
            setOpen(false);
            onSelectMode?.('group');
            if (!activeGroupId && groups.length > 0) onSelectGroup(groups[0].id);
            else if (groups.length === 0) onOpenCommunity();
          }}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-studio-transform duration-fast ease-studio-out ${
            effectiveMode === 'group'
              ? 'bg-studio-accent text-studio-on-accent shadow-sm'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t.pages.groupsTitle || t.team.communityNavLabel}</span>
        </button>
      </div>

      {/* Active workspace identity & dropdown selector */}
      <button
        type="button"
        data-testid="studio-workspace-switcher-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-studio-panel border border-studio-border hover:border-studio-accent/60 text-start transition-studio-transform duration-fast ease-studio-out"
      >
        {effectiveMode === 'group' ? (
          <span className="w-9 h-9 rounded-xl bg-studio-accent/20 border border-studio-accent/35 text-studio-accent flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" aria-hidden="true" />
          </span>
        ) : (
          <UserAvatar name={personalName} avatarUrl={avatarUrl} size="sm" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-studio-accent truncate">
            {effectiveMode === 'group' ? t.team.communityNavLabel : t.team.communityPersonalProject}
          </span>
          <span className="block text-[13px] font-bold text-studio-text truncate">{label}</span>
          <span className="block text-[11px] text-studio-muted truncate">{subLabel}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-studio-muted shrink-0 transition-studio-transform duration-fast ease-studio-out ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.team.workspaceSwitcherLabel}
          className="absolute z-30 mt-1 w-full rounded-2xl bg-studio-panel border border-studio-border shadow-2xl p-2 space-y-1.5"
        >
          <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-studio-muted">
            {t.team.communityPersonalProject}
          </div>
          <button
            type="button"
            role="option"
            aria-selected={effectiveMode === 'personal'}
            onClick={pickPersonal}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-start text-xs font-semibold transition-studio-transform duration-fast ease-studio-out ${
              effectiveMode === 'personal'
                ? 'bg-studio-accent/18 text-studio-text border border-studio-accent/35'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/75'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <UserIcon className="w-3.5 h-3.5 shrink-0 text-studio-accent" aria-hidden="true" />
              <span className="truncate">{personalName}</span>
            </span>
            {effectiveMode === 'personal' && <Check className="w-3.5 h-3.5 text-studio-accent shrink-0" />}
          </button>

          <div className="px-2 pt-1.5 border-t border-studio-border/60 text-[10px] font-bold uppercase tracking-wider text-studio-muted">
            {t.team.communityNavLabel}
          </div>

          {groups.length === 0 ? (
            <div className="px-2.5 py-2 rounded-xl bg-studio-bg/70 border border-studio-border/60 text-[11px] text-studio-muted">
              {t.team.communityNoGroupsTitle}
            </div>
          ) : (
            <div className="max-h-40 overflow-y-auto studio-scroll space-y-1">
              {groups.map((grp) => {
                const selected = effectiveMode === 'group' && grp.id === activeGroupId;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => pickGroup(grp.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-start text-xs font-semibold transition-studio-transform duration-fast ease-studio-out ${
                      selected
                        ? 'bg-studio-accent/18 text-studio-text border border-studio-accent/35'
                        : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/75'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Users className="w-3.5 h-3.5 shrink-0 text-studio-info" aria-hidden="true" />
                      <span className="truncate">{grp.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-studio-muted">{grp.members}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-studio-accent" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-1.5 border-t border-studio-border/60 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setOpen(false); onSelectMode?.('group'); onOpenCommunity(); }}
              className="flex-1 px-2.5 py-2 rounded-xl text-[11px] font-bold bg-studio-accent/15 hover:bg-studio-accent/25 text-studio-accent inline-flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="truncate">{t.team.communityCreateGroupBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenAccount(); }}
              className="px-2.5 py-2 rounded-xl text-[11px] font-semibold bg-studio-card hover:bg-studio-card/80 text-studio-text transition-studio-transform duration-fast ease-studio-out"
            >
              {t.team.accountSettingsNav}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
