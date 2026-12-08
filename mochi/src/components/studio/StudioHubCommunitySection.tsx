// Studio Hub Community Groups & Co-Creation workbench view (studio-* tokens only).
import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Hammer, Plus, Shield, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore } from '../../store/useSocialStore';
import { groupStudioApi, type GroupDetailRecord, type GroupRole } from '../../api/groupStudio';
import { UserAvatar } from '../common/UserAvatar';

export interface StudioHubCommunitySectionProps {
  onOpenMap?: (mapId: string) => void;
  onRequireAuth?: () => void;
}

export const StudioHubCommunitySection: React.FC<StudioHubCommunitySectionProps> = ({
  onOpenMap,
  onRequireAuth
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const groups = useSocialStore((s) => s.groups);
  const syncCommunityPublic = useSocialStore((s) => s.syncCommunityPublic);
  const createCloudGroup = useSocialStore((s) => s.createCloudGroup);
  const toggleCloudGroup = useSocialStore((s) => s.toggleCloudGroup);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GroupDetailRecord | null>(null);
  const [groupName, setGroupName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void syncCommunityPublic(token);
  }, [token, syncCommunityPublic]);

  useEffect(() => {
    if (!selectedId && groups.length > 0) {
      setSelectedId(groups[0].id);
    }
  }, [groups, selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const next = await groupStudioApi.getGroupDetail(id, token);
      setDetail(next);
    } catch {
      setDetail(null);
    }
  }, [token]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const handleCreateGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) { onRequireAuth?.(); return; }
    if (!groupName.trim() || isBusy) return;
    setIsBusy(true);
    setError(null);
    try {
      await createCloudGroup(groupName.trim(), '', token);
      setGroupName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateProject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || !detail || !projectTitle.trim() || isBusy) return;
    setIsBusy(true);
    setError(null);
    try {
      const draft = await groupStudioApi.createGroupProject(
        detail.id,
        { title: projectTitle.trim() },
        token
      );
      setProjectTitle('');
      onOpenMap?.(draft.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start community project');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRoleToggle = async (memberId: string, currentRole: GroupRole) => {
    if (!detail || !token) return;
    const nextRole = currentRole === 'developer' ? 'member' : 'developer';
    await groupStudioApi.setMemberRole(detail.id, memberId, nextRole, token);
    await loadDetail(detail.id);
  };

  const isOwner = Boolean(detail && user && detail.ownerId === user.id);
  const canCoCreate = detail?.myRole === 'owner' || detail?.myRole === 'developer';

  return (
    <section data-testid="studio-hub-community-section" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-studio-text">
            {t.team.communitySectionTitle}
          </h2>
          <p className="text-xs text-studio-muted mt-0.5">{t.team.communitySectionHint}</p>
        </div>

        <form onSubmit={(e) => void handleCreateGroup(e)} className="flex items-center gap-2">
          <input
            type="text"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder={t.team.communityGroupNamePlaceholder}
            aria-label={t.team.communityGroupNamePlaceholder}
            className="w-44 px-3 py-1.5 rounded-lg text-xs bg-studio-panel border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
          />
          <button
            type="submit"
            disabled={isBusy}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-studio-accent text-studio-on-accent flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.team.communityCreateGroupBtn}</span>
          </button>
        </form>
      </div>

      {error && <p role="alert" className="text-xs text-studio-danger">{error}</p>}

      {groups.length === 0 ? (
        <div className="rounded-xl bg-studio-panel border border-studio-border p-8 text-center space-y-1.5">
          <Users className="w-6 h-6 mx-auto text-studio-muted" aria-hidden="true" />
          <div className="text-xs font-bold text-studio-text">{t.team.communityNoGroupsTitle}</div>
          <p className="text-[11px] text-studio-muted">{t.team.communityNoGroupsHint}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-4">
          <div className="space-y-1.5">
            {groups.map((grp) => {
              const active = grp.id === selectedId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedId(grp.id)}
                  className={`w-full px-3 py-2 rounded-xl border text-start transition-colors ${
                    active
                      ? 'bg-studio-card border-studio-accent text-studio-text'
                      : 'bg-studio-panel border-studio-border text-studio-muted hover:text-studio-text hover:bg-studio-hover'
                  }`}
                >
                  <div className="text-xs font-bold truncate">{grp.name}</div>
                  <div className="text-[10px] text-studio-muted mt-0.5">
                    {grp.members} {t.pages.members}
                  </div>
                </button>
              );
            })}
          </div>

          {detail && (
            <div className="rounded-xl bg-studio-panel border border-studio-border p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-studio-text">{detail.name}</h3>
                  <p className="text-xs text-studio-muted">{detail.description || t.team.communitySectionHint}</p>
                </div>
                {token && (
                  <button
                    type="button"
                    onClick={() => void toggleCloudGroup(detail.id, token).then(() => loadDetail(detail.id))}
                    className="px-3 py-1 rounded-lg text-xs font-semibold bg-studio-bg border border-studio-border text-studio-text hover:border-studio-accent"
                  >
                    {detail.joined ? t.pages.leaveGroup : t.pages.joinGroup}
                  </button>
                )}
              </div>

              {canCoCreate && (
                <form onSubmit={(e) => void handleCreateProject(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder={t.pages.groupCreateProjectPlaceholder}
                    aria-label={t.pages.groupCreateProjectPlaceholder}
                    className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
                  />
                  <button
                    type="submit"
                    disabled={!projectTitle.trim() || isBusy}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-studio-accent text-studio-on-accent flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.team.communityNewGameBtn}</span>
                  </button>
                </form>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-studio-muted">
                  {t.pages.groupProjectsTitle} ({detail.projects.length})
                </div>
                {detail.projects.length === 0 ? (
                  <p className="text-xs text-studio-muted">{t.pages.groupProjectsEmpty}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {detail.projects.map((proj) => (
                      <div key={proj.id} className="rounded-lg bg-studio-bg border border-studio-border px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-studio-text truncate">{proj.title}</div>
                          <div className="text-[10px] text-studio-muted">v{proj.gameVersion || '1.0.0'}</div>
                        </div>
                        {canCoCreate && (
                          <button
                            type="button"
                            onClick={() => onOpenMap?.(proj.id)}
                            className="px-2.5 py-1 rounded-md bg-studio-accent text-studio-on-accent text-[11px] font-bold flex items-center gap-1 shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            <span>{t.pages.groupOpenInStudioBtn}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-studio-muted">
                  {t.pages.groupMembersTitle} ({detail.members.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detail.members.map((m) => (
                    <div key={m.userId} className="rounded-lg bg-studio-bg border border-studio-border px-2.5 py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          name={m.displayName || m.username}
                          avatarUrl={m.avatarUrl}
                          size="xs"
                          online={m.presence !== 'offline'}
                          tone="studio"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-studio-text truncate">{m.displayName || m.username}</div>
                          <div className="text-[10px] text-studio-muted flex items-center gap-1">
                            <Shield className="w-2.5 h-2.5 text-studio-accent" aria-hidden="true" />
                            <span>{m.role}</span>
                          </div>
                        </div>
                      </div>
                      {isOwner && m.userId !== detail.ownerId && (
                        <button
                          type="button"
                          onClick={() => void handleRoleToggle(m.userId, m.role)}
                          className="px-2 py-0.5 rounded bg-studio-panel border border-studio-border text-[10px] text-studio-text hover:border-studio-accent shrink-0"
                        >
                          {m.role === 'developer' ? t.pages.groupDemoteMemberBtn : t.pages.groupPromoteDevBtn}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
