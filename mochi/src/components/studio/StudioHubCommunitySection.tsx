// Studio Hub Community Groups & Co-Creation workbench view (studio-* tokens only).
import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore } from '../../store/useSocialStore';
import { groupStudioApi, type GroupDetailRecord, type GroupRole } from '../../api/groupStudio';
import { StudioHubGroupDetailPane } from './StudioHubGroupDetailPane';

export interface StudioHubCommunitySectionProps {
  activeGroupId?: string | null;
  onSelectActiveGroup?: (groupId: string | null) => void;
  onOpenMap?: (mapId: string) => void;
  onRequireAuth?: () => void;
}

export const StudioHubCommunitySection: React.FC<StudioHubCommunitySectionProps> = ({
  activeGroupId = null,
  onSelectActiveGroup,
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

  const [selectedId, setSelectedId] = useState<string | null>(activeGroupId);
  const [detail, setDetail] = useState<GroupDetailRecord | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void syncCommunityPublic(token);
  }, [token, syncCommunityPublic]);

  useEffect(() => {
    if (activeGroupId) setSelectedId(activeGroupId);
    else if (!selectedId && groups.length > 0) setSelectedId(groups[0].id);
  }, [groups, selectedId, activeGroupId]);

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
      await createCloudGroup(groupName.trim(), groupDesc.trim(), token);
      setGroupName('');
      setGroupDesc('');
      const latest = useSocialStore.getState().groups[0];
      if (latest) {
        setSelectedId(latest.id);
        onSelectActiveGroup?.(latest.id);
      }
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
      const draft = await groupStudioApi.createGroupProject(detail.id, { title: projectTitle.trim() }, token);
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
    await groupStudioApi.setMemberRole(detail.id, memberId, currentRole === 'developer' ? 'member' : 'developer', token);
    await loadDetail(detail.id);
  };

  const isOwner = Boolean(detail && user && detail.ownerId === user.id);
  const canCoCreate = detail?.myRole === 'owner' || detail?.myRole === 'developer';
  const isUsingThisWorkspace = Boolean(detail && activeGroupId === detail.id);

  return (
    <section data-testid="studio-hub-community-section" className="space-y-6 max-w-6xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-studio-text">{t.team.communitySectionTitle}</h2>
        <p className="text-sm text-studio-muted mt-1">{t.team.communitySectionHint}</p>
      </div>

      <form
        onSubmit={(e) => void handleCreateGroup(e)}
        className="rounded-2xl bg-studio-panel border border-studio-border p-4 grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-3"
      >
        <input
          type="text"
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          placeholder={t.team.communityGroupNamePlaceholder}
          aria-label={t.team.communityGroupNamePlaceholder}
          className="px-4 py-2.5 rounded-xl text-sm bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
        />
        <input
          type="text"
          value={groupDesc}
          onChange={(e) => setGroupDesc(e.target.value)}
          placeholder={t.team.communityGroupDescPlaceholder}
          aria-label={t.team.communityGroupDescPlaceholder}
          className="px-4 py-2.5 rounded-xl text-sm bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent"
        />
        <button
          type="submit"
          disabled={!groupName.trim() || isBusy}
          className="px-5 py-2.5 rounded-xl text-sm font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center justify-center gap-2 disabled:opacity-50 transition-studio-transform duration-fast ease-studio-out"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{t.team.communityCreateGroupBtn}</span>
        </button>
      </form>

      {error && <p role="alert" className="text-sm text-studio-danger">{error}</p>}

      {groups.length === 0 ? (
        <div className="rounded-2xl bg-studio-panel border border-studio-border p-10 text-center space-y-2">
          <Users className="w-8 h-8 mx-auto text-studio-muted" aria-hidden="true" />
          <div className="text-base font-bold text-studio-text">{t.team.communityNoGroupsTitle}</div>
          <p className="text-sm text-studio-muted max-w-md mx-auto">{t.team.communityNoGroupsHint}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
          <div className="space-y-2">
            {groups.map((grp) => {
              const active = grp.id === selectedId;
              const isWorkspace = grp.id === activeGroupId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedId(grp.id)}
                  className={`w-full px-4 py-3 rounded-2xl border text-start transition-studio-transform duration-fast ease-studio-out ${
                    active
                      ? 'bg-studio-card border-studio-accent text-studio-text shadow-sm'
                      : 'bg-studio-panel border-studio-border text-studio-muted hover:text-studio-text hover:bg-studio-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{grp.name}</span>
                    {isWorkspace && (
                      <span className="px-2 py-0.5 rounded-full bg-studio-accent/20 text-studio-accent text-[11px] font-bold shrink-0">
                        {t.team.usingGroupWorkspaceBadge}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-studio-muted mt-1">{grp.members} {t.pages.members}</div>
                </button>
              );
            })}
          </div>

          {detail && (
            <StudioHubGroupDetailPane
              detail={detail}
              isOwner={isOwner}
              canCoCreate={canCoCreate}
              isUsingThisWorkspace={isUsingThisWorkspace}
              hasToken={Boolean(token)}
              projectTitle={projectTitle}
              isBusy={isBusy}
              onProjectTitleChange={setProjectTitle}
              onCreateProject={(e) => void handleCreateProject(e)}
              onToggleWorkspace={onSelectActiveGroup ? () => onSelectActiveGroup(isUsingThisWorkspace ? null : detail.id) : undefined}
              onToggleJoin={() => void toggleCloudGroup(detail.id, token).then(() => loadDetail(detail.id))}
              onOpenMap={onOpenMap}
              onToggleRole={(id, role) => void handleRoleToggle(id, role)}
            />
          )}
        </div>
      )}
    </section>
  );
};
