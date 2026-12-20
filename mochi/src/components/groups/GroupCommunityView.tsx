// Community Group Hub detail view: member avatars & roles, shared Studio co-creation worlds, and published group games.
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Hammer, Plus, RefreshCw, Shield, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore } from '../../store/useSocialStore';
import {
  groupStudioApi,
  type GroupDetailRecord,
  type GroupRole
} from '../../api/groupStudio';
import { resolveStudioExternalUrl } from '../../routes/studioRouting';
import { GroupRosterPanels } from './GroupRosterPanels';

export interface GroupCommunityViewProps {
  groupId: string;
  onBack: () => void;
}

export const GroupCommunityView: React.FC<GroupCommunityViewProps> = ({ groupId, onBack }) => {
  const { t } = useI18n();
  const p = t.pages;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const toggleCloudGroup = useSocialStore((s) => s.toggleCloudGroup);

  const [detail, setDetail] = useState<GroupDetailRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  const loadDetail = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await groupStudioApi.getGroupDetail(groupId, token);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load community group');
    } finally {
      setIsLoading(false);
    }
  }, [groupId, token]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const roleLabel = (role: GroupRole): string => {
    if (role === 'owner') return p.groupRoleOwner;
    if (role === 'developer') return p.groupRoleDeveloper;
    return p.groupRoleMember;
  };

  const canCoCreate = detail?.myRole === 'owner' || detail?.myRole === 'developer';
  const isOwner = Boolean(detail && user && detail.ownerId === user.id);

  const handleToggleMembership = async () => {
    if (!detail || !token) return;
    await toggleCloudGroup(detail.id, token);
    await loadDetail();
  };

  const handleRoleToggle = async (memberId: string, currentRole: GroupRole) => {
    if (!detail || !token) return;
    const nextRole = currentRole === 'developer' ? 'member' : 'developer';
    await groupStudioApi.setMemberRole(detail.id, memberId, nextRole, token);
    await loadDetail();
  };

  const handleCreateProject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail || !token || !newProjectTitle.trim() || isCreatingProject) return;
    setIsCreatingProject(true);
    setError(null);
    try {
      const draft = await groupStudioApi.createGroupProject(
        detail.id,
        { title: newProjectTitle.trim() },
        token
      );
      setNewProjectTitle('');
      window.open(resolveStudioExternalUrl(draft.id), '_blank', 'noopener');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project');
    } finally {
      setIsCreatingProject(false);
    }
  };

  if (isLoading && !detail) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={p.groupsTitle}
        className="mochi-panel py-12 flex justify-center text-[color:var(--mochi-text-muted)]"
      >
        <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mochi-panel space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{p.groupsTitle}</span>
        </button>
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      </div>
    );
  }

  return (
    <div data-testid="group-community-detail" className="space-y-5">
      <div className="mochi-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{p.groupsTitle}</span>
          </button>

          {token && (
            <button
              type="button"
              onClick={() => void handleToggleMembership()}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                detail.joined ? 'mochi-btn-secondary' : 'mochi-btn-primary'
              }`}
            >
              {detail.joined ? p.leaveGroup : p.joinGroup}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="mochi-icon-badge shrink-0">
              <Users className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-[color:var(--mochi-text)] truncate">
                  {detail.name}
                </h2>
                <span className="mochi-chip text-[11px]">
                  {detail.membersCount} {p.members}
                </span>
                {detail.myRole && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tone-accent/15 text-tone-hud border border-tone-accent/30 text-[11px] font-bold">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span>{roleLabel(detail.myRole)}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[color:var(--mochi-text-sub)] mt-1">
                {detail.description || p.groupsSubtitle}
              </p>
            </div>
          </div>
        </div>
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      </div>

      {/* Community Co-Creation Studio Worlds */}
      <section className="mochi-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[color:var(--mochi-text)]">
              {p.groupProjectsTitle}
            </h3>
          </div>
          <span className="mochi-chip text-[11px]">{detail.projects.length}</span>
        </div>

        {canCoCreate && (
          <form onSubmit={(e) => void handleCreateProject(e)} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newProjectTitle}
              onChange={(e) => setNewProjectTitle(e.target.value)}
              placeholder={p.groupCreateProjectPlaceholder}
              aria-label={p.groupCreateProjectPlaceholder}
              className="mochi-input-soft flex-1"
            />
            <button
              type="submit"
              disabled={!newProjectTitle.trim() || isCreatingProject}
              className="mochi-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isCreatingProject ? p.groupCreatingProjectBtn : p.groupCreateProjectBtn}</span>
            </button>
          </form>
        )}

        {detail.projects.length === 0 ? (
          <p className="text-xs text-[color:var(--mochi-text-muted)]">{p.groupProjectsEmpty}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {detail.projects.map((proj) => (
              <div key={proj.id} className="mochi-card-soft flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[color:var(--mochi-text)] truncate">
                    {proj.title}
                  </div>
                  <div className="text-[11px] text-[color:var(--mochi-text-muted)] font-mono mt-0.5">
                    v{proj.gameVersion || proj.versionNumber || '1.0.0'}
                  </div>
                </div>
                {canCoCreate && (
                  <a
                    href={resolveStudioExternalUrl(proj.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mochi-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{p.groupOpenInStudioBtn}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <GroupRosterPanels
        groupName={detail.name}
        ownerId={detail.ownerId}
        isOwner={isOwner}
        members={detail.members}
        games={detail.games}
        roleLabel={roleLabel}
        onToggleRole={handleRoleToggle}
      />
    </div>
  );
};
