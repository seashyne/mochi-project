// Detail pane for a selected community group in Studio Hub: workspace toggle,
// co-creation project launcher, member roles, shared projects, and games.

import React from 'react';
import { CheckCircle2, FolderOpen, Globe2, Play, Plus, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { GroupDetailRecord, GroupRole } from '../../api/groupStudio';

export interface StudioHubGroupDetailPaneProps {
  detail: GroupDetailRecord;
  isOwner: boolean;
  canCoCreate: boolean;
  isUsingThisWorkspace: boolean;
  hasToken: boolean;
  projectTitle: string;
  isBusy: boolean;
  onProjectTitleChange: (value: string) => void;
  onCreateProject: (e: React.FormEvent) => void;
  onToggleWorkspace?: () => void;
  onToggleJoin: () => void;
  onOpenMap?: (mapId: string) => void;
  onToggleRole: (userId: string, role: GroupRole) => void;
}

export const StudioHubGroupDetailPane: React.FC<StudioHubGroupDetailPaneProps> = ({
  detail,
  isOwner,
  canCoCreate,
  isUsingThisWorkspace,
  hasToken,
  projectTitle,
  isBusy,
  onProjectTitleChange,
  onCreateProject,
  onToggleWorkspace,
  onToggleJoin,
  onOpenMap,
  onToggleRole
}) => {
  const { t } = useI18n();

  return (
    <div data-testid="studio-hub-group-detail" className="rounded-2xl bg-studio-panel border border-studio-border p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-studio-text truncate">{detail.name}</h3>
            {isUsingThisWorkspace && (
              <span className="px-2 py-0.5 rounded-full bg-studio-accent/20 text-studio-accent text-[11px] font-bold shrink-0">
                {t.team.usingGroupWorkspaceBadge}
              </span>
            )}
          </div>
          {detail.description && <p className="text-xs text-studio-muted mt-1">{detail.description}</p>}
          <p className="text-xs text-studio-muted mt-1 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{detail.membersCount} {t.pages.members}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onToggleWorkspace && (
            <button
              type="button"
              data-testid="group-toggle-workspace-btn"
              onClick={onToggleWorkspace}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent transition-studio-transform duration-fast ease-studio-out"
            >
              {isUsingThisWorkspace ? t.team.backToPersonalBtn : t.team.switchToGroupBtn}
            </button>
          )}
          <button
            type="button"
            data-testid="group-toggle-join-btn"
            disabled={!hasToken}
            onClick={onToggleJoin}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-studio-card hover:bg-studio-card border border-studio-border text-studio-text disabled:opacity-50 transition-studio-transform duration-fast ease-studio-out"
          >
            {detail.joined ? t.pages.leaveGroup : t.pages.joinGroup}
          </button>
        </div>
      </div>

      {canCoCreate && (
        <form onSubmit={onCreateProject} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => onProjectTitleChange(e.target.value)}
            placeholder={t.team.communityNewGameBtn}
            aria-label={t.team.communityNewGameBtn}
            className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl text-sm bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
          />
          <button
            type="submit"
            data-testid="group-create-project-btn"
            disabled={!projectTitle.trim() || isBusy}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center gap-1.5 disabled:opacity-50 transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.team.communityNewGameBtn}</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-studio-muted">Members</h4>
          <ul className="space-y-1.5">
            {detail.members.map((member) => (
              <li
                key={member.userId}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-studio-bg border border-studio-border/70"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-studio-text truncate">
                    {member.displayName || member.username}
                  </span>
                  <span className="block text-[11px] text-studio-muted truncate">@{member.username}</span>
                </span>
                {isOwner && member.role !== 'owner' ? (
                  <button
                    type="button"
                    onClick={() => onToggleRole(member.userId, member.role)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-studio-card hover:bg-studio-card border border-studio-border text-studio-text shrink-0 transition-studio-transform duration-fast ease-studio-out"
                  >
                    {member.role === 'developer' ? t.team.roleViewer : t.team.roleEditor}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-studio-muted shrink-0 capitalize">
                    {member.role === 'owner' ? t.team.ownerLabel : member.role}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-studio-muted">Shared Projects</h4>
            {detail.projects.length === 0 ? (
              <p className="text-xs text-studio-muted">{t.team.communityNoGroupsHint}</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.projects.map((proj) => (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => onOpenMap?.(proj.id)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-studio-bg hover:bg-studio-card border border-studio-border/70 text-start transition-studio-transform duration-fast ease-studio-out"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-studio-accent shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold text-studio-text truncate">{proj.title}</span>
                      <CheckCircle2 className="w-3 h-3 ml-auto text-studio-muted shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {detail.games.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-studio-muted">Community Games</h4>
              <ul className="space-y-1.5">
                {detail.games.map((game) => (
                  <li
                    key={game.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-studio-bg border border-studio-border/70"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Globe2 className="w-3.5 h-3.5 text-studio-muted shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold text-studio-text truncate">{game.title}</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-studio-muted shrink-0">
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>{game.playCount}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
