// Modern Mochi Studio Desktop Workbench Launcher: unified Local Disk + Cloud + Group
// project management with Grid/List view modes, sorting, starter templates,
// `.mochi` file import, and quick workspace/preferences controls.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { groupStudioApi } from '../../api/groupStudio';
import { useAuthStore } from '../../store/useAuthStore';
import { useThemeStore } from '../../store/useThemeStore';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { getStudioSurfaceTheme, useStudioUiTokens } from '../../store/useStudioUiTokens';
import { getThemePreset } from '../../theme/themeCatalog';
import { STUDIO_TEMPLATES, StudioTemplateDefinition } from './templates/studioTemplates';
import { StudioHubTemplates } from './StudioHubTemplates';
import { StudioHubRecentList } from './StudioHubRecentList';
import { StudioHubCommunitySection } from './StudioHubCommunitySection';
import { StudioHubAccountSection } from './StudioHubAccountSection';
import { StudioAnalyticsPanel } from './StudioAnalyticsPanel';
import { StudioHubSidebar, type StudioHubSection } from './StudioHubSidebar';
import type { StudioWorkspaceMode } from './StudioHubWorkspaceSwitcher';
import { StudioHubTopBar } from './StudioHubTopBar';
import { useSocialStore } from '../../store/useSocialStore';
import { useStudioHubProjects, type ProjectSourceFilter } from './useStudioHubProjects';

export interface StudioHubProps {
  onOpenMap?: (mapId: string) => void;
  onCreateFromTemplate?: (template: StudioTemplateDefinition) => void;
  onCreateBlank?: () => void;
  onRequireAuth?: () => void;
  onOpenAuthMode?: (mode: 'signin' | 'signup') => void;
  onSignOut?: () => void;
  onBackToPortal?: () => void;
}

export const StudioHub: React.FC<StudioHubProps> = ({
  onOpenMap,
  onCreateFromTemplate,
  onCreateBlank,
  onRequireAuth,
  onOpenAuthMode,
  onSignOut,
  onBackToPortal
}) => {
  const { token, user, logout } = useAuthStore();
  const groups = useSocialStore((s) => s.groups);
  const syncCommunityPublic = useSocialStore((s) => s.syncCommunityPublic);
  const theme = useThemeStore((s) => s.theme);
  const activePresetId = useThemeStore((s) => s.activePresetId);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);
  const activePreset = getThemePreset(activePresetId);
  const surface = useStudioUiTokens((s) => s.surface);
  const updateTokens = useStudioUiTokens((s) => s.updateTokens);
  const activeSurfaceTheme = getStudioSurfaceTheme(surface);
  const activeThemeName = activeSurfaceTheme?.name ?? activePreset.name;

  const handleToggleStudioTheme = useCallback(() => {
    const nextScheme = theme === 'dark' ? 'light' : 'dark';
    setThemePreference(nextScheme);
    if (surface !== 'default') {
      updateTokens({ surface: nextScheme === 'light' ? 'daylight' : 'obsidian' });
    }
  }, [theme, surface, setThemePreference, updateTokens]);

  const hubViewMode = useStudioPreferences((s) => s.hubViewMode);
  const hubSortBy = useStudioPreferences((s) => s.hubSortBy);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<ProjectSourceFilter>('all');
  const [activeSection, setActiveSection] = useState<StudioHubSection>('workspace');
  const [workspaceMode, setWorkspaceMode] = useState<StudioWorkspaceMode>('personal');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [groupNotice, setGroupNotice] = useState<string | null>(null);

  useEffect(() => {
    void syncCommunityPublic(token);
  }, [token, syncCommunityPublic]);

  const activeGroup = useMemo(
    () => (workspaceMode === 'group' && activeGroupId ? groups.find((g) => g.id === activeGroupId) ?? null : null),
    [groups, activeGroupId, workspaceMode]
  );

  const handleSelectMode = useCallback((mode: StudioWorkspaceMode) => {
    setWorkspaceMode(mode);
    if (mode === 'personal') {
      setActiveGroupId(null);
      if (activeSection === 'community') setActiveSection('workspace');
    } else if (!activeGroupId && groups.length > 0) {
      setActiveGroupId(groups[0].id);
    }
  }, [activeGroupId, groups, activeSection]);

  const handleSelectGroup = useCallback((gid: string | null) => {
    setActiveGroupId(gid);
    setWorkspaceMode(gid ? 'group' : 'personal');
  }, []);

  const {
    drafts, isLoadingDrafts, draftsError, isCreating, notice,
    fetchDrafts, handleCreateBlank, handleUseTemplate, handleImportMochi,
    handleRenameDraft, handleDuplicateDraft, handleExportDraft, handleDeleteDraft
  } = useStudioHubProjects({ token, onOpenMap, onCreateBlank, onCreateFromTemplate });

  const handleCreateBlankInContext = useCallback(async () => {
    if (activeGroup && token) {
      setGroupNotice(null);
      try {
        const draft = await groupStudioApi.createGroupProject(activeGroup.id, { title: 'New Experience' }, token);
        onOpenMap?.(draft.id);
        return;
      } catch (err) {
        setGroupNotice(err instanceof Error ? err.message : 'Unable to create group project');
        return;
      }
    }
    await handleCreateBlank();
  }, [activeGroup, token, onOpenMap, handleCreateBlank]);

  const handleUseTemplateInContext = useCallback(
    (template: StudioTemplateDefinition) => {
      if (activeGroup && token) {
        setGroupNotice(null);
        void groupStudioApi
          .createGroupProject(activeGroup.id, { title: template.name, description: template.description }, token)
          .then((draft) => onOpenMap?.(draft.id))
          .catch((err) => setGroupNotice(err instanceof Error ? err.message : 'Unable to create group project'));
        return;
      }
      void handleUseTemplate(template);
    },
    [activeGroup, token, onOpenMap, handleUseTemplate]
  );

  const counts = useMemo(() => ({
    all: drafts.length,
    local: drafts.filter((d) => d.storageSource === 'local' || d.storageSource === 'synced').length,
    cloud: drafts.filter((d) => d.storageSource === 'cloud' || d.storageSource === 'synced').length,
    shared: drafts.filter((d) => Boolean(d.accessRole && d.accessRole !== 'owner')).length
  }), [drafts]);

  const filteredDrafts = useMemo(() => {
    const list = drafts.filter((d) => {
      if (workspaceMode === 'group' && activeGroupId) {
        if (d.groupId !== activeGroupId) return false;
      } else if (workspaceMode === 'personal' && d.groupId) {
        return false;
      }
      if (projectFilter === 'local' && d.storageSource !== 'local' && d.storageSource !== 'synced') return false;
      if (projectFilter === 'cloud' && d.storageSource !== 'cloud' && d.storageSource !== 'synced') return false;
      if (projectFilter === 'shared' && (!d.accessRole || d.accessRole === 'owner')) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${d.title} ${d.description ?? ''} ${d.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (hubSortBy === 'name') return (a.title || '').localeCompare(b.title || '');
      if (hubSortBy === 'parts') return (b.objectCount ?? 0) - (a.objectCount ?? 0);
      if (hubSortBy === 'size') return (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0);
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });
    return list;
  }, [drafts, activeGroupId, projectFilter, searchQuery, hubSortBy]);

  const needsFirstGroup = workspaceMode === 'group' && !activeGroup;
  const showTemplates = !needsFirstGroup && (activeSection === 'workspace' || activeSection === 'templates');
  const showProjects = !needsFirstGroup && (activeSection === 'workspace' || activeSection === 'projects');
  const showCommunity = activeSection === 'community' || (needsFirstGroup && activeSection !== 'account' && activeSection !== 'analytics');
  const displayNotice = groupNotice || notice;

  return (
    <div
      data-testid="studio-hub-landing"
      onContextMenu={(event) => event.preventDefault()}
      className="studio-hub h-full min-h-screen w-full bg-studio-bg text-studio-text border border-studio-border/40 flex overflow-hidden font-sans"
    >
      <StudioHubSidebar
        activeSection={activeSection} onSection={setActiveSection}
        projectFilter={projectFilter} onProjectFilter={setProjectFilter}
        counts={counts} groups={groups} workspaceMode={workspaceMode}
        activeGroupId={activeGroupId} onSelectMode={handleSelectMode} onSelectGroup={handleSelectGroup}
        isCreating={isCreating} onCreateBlank={() => void handleCreateBlankInContext()}
        onImportMochi={() => void handleImportMochi()} theme={theme} presetName={activeThemeName}
        onToggleTheme={handleToggleStudioTheme} username={user?.username} displayName={user?.displayName}
        avatarUrl={user?.avatarUrl} onRequireAuth={onRequireAuth}
        onOpenAuthMode={onOpenAuthMode} onBackToPortal={onBackToPortal}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-studio-bg">
        <StudioHubTopBar
          activeSection={activeSection} workspaceMode={workspaceMode}
          activeGroupName={activeGroup?.name ?? null} onClearGroup={() => handleSelectMode('personal')}
          count={filteredDrafts.length} searchQuery={searchQuery} onSearchQueryChange={setSearchQuery}
          projectFilter={projectFilter} onProjectFilter={setProjectFilter}
          hubSortBy={hubSortBy} onSortChange={(key) => updatePreferences({ hubSortBy: key })}
          hubViewMode={hubViewMode} onViewModeChange={(mode) => updatePreferences({ hubViewMode: mode })}
          hasToken={Boolean(token)} isLoadingDrafts={isLoadingDrafts}
          onRefresh={() => void fetchDrafts()} presetName={activeThemeName} onToggleTheme={handleToggleStudioTheme}
        />

        <div aria-hidden="true" className="h-px w-full shrink-0 bg-studio-ribbon" />

        <main className={`flex-1 overflow-y-auto studio-scroll ${activeSection === 'analytics' ? 'flex flex-col' : 'p-6 space-y-7'}`}>
          {displayNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-studio-panel border border-studio-accent/40 text-xs font-medium text-studio-accent">
              {displayNotice}
            </div>
          )}

          {activeSection === 'analytics' && (
            <StudioAnalyticsPanel token={token} onRequireAuth={onRequireAuth} />
          )}

          {showCommunity && (
            <StudioHubCommunitySection
              activeGroupId={activeGroupId}
              onSelectActiveGroup={(gid) => { handleSelectGroup(gid); if (gid) setActiveSection('workspace'); }}
              onOpenMap={onOpenMap}
              onRequireAuth={onRequireAuth}
            />
          )}

          {activeSection === 'account' && (
            <StudioHubAccountSection
              theme={theme} presetName={activeThemeName} onToggleTheme={handleToggleStudioTheme}
              onOpenAuthMode={onOpenAuthMode ?? (() => onRequireAuth?.())}
              onSignOut={onSignOut ?? logout} onBackToPortal={onBackToPortal}
            />
          )}

          {showTemplates && (
            <section data-testid="template-chooser-section">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-studio-text">
                    {activeGroup ? `Start in ${activeGroup.name}` : 'Start with a Template'}
                  </h2>
                  <p className="text-xs text-studio-muted mt-0.5">
                    Start a new 3D world with scenes, terrain, and interactive gameplay
                  </p>
                </div>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-studio-accent hover:underline"
                  >
                    Clear filter
                  </button>
                )}
              </div>
              <StudioHubTemplates
                templates={STUDIO_TEMPLATES}
                onUseTemplate={handleUseTemplateInContext}
                searchQuery={searchQuery}
                isCreating={isCreating}
              />
            </section>
          )}

          {showProjects && (
            <section data-testid="recent-drafts-section">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-studio-text">
                    {activeGroup ? `${activeGroup.name} Experiences` : 'Recent Experiences & Project Files'}
                  </h2>
                  <p className="text-xs text-studio-muted mt-0.5">
                    {activeGroup
                      ? 'Shared drafts scoped to this community group workspace'
                      : 'Your saved worlds, snapshots, and synced cloud projects'}
                  </p>
                </div>
              </div>
              <StudioHubRecentList
                drafts={filteredDrafts}
                viewMode={hubViewMode}
                isLoading={isLoadingDrafts}
                error={draftsError}
                onEditDraft={(id) => onOpenMap?.(id)}
                onRetry={() => void fetchDrafts()}
                onCreateNew={() => void handleCreateBlankInContext()}
                onRenameDraft={(d, title) => void handleRenameDraft(d, title)}
                onDuplicateDraft={(d) => void handleDuplicateDraft(d)}
                onExportDraft={(d) => void handleExportDraft(d)}
                onDeleteDraft={(d) => void handleDeleteDraft(d)}
              />
            </section>
          )}
        </main>
      </div>
    </div>
  );
};
