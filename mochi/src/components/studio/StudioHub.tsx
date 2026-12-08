// Modern Mochi Studio Desktop Workbench Launcher: unified Local Disk + Cloud
// project management with Grid/List view modes, sorting, starter templates,
// `.mochi` file import, and quick workspace/preferences controls.

import React, { useMemo, useState } from 'react';
import { LayoutGrid, List, RefreshCw, Search } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useThemeStore } from '../../store/useThemeStore';
import { useStudioPreferences, type HubSortKey } from '../../store/useStudioPreferences';
import { getThemePreset } from '../../theme/themeCatalog';
import { STUDIO_TEMPLATES, StudioTemplateDefinition } from './templates/studioTemplates';
import { StudioHubTemplates } from './StudioHubTemplates';
import { StudioHubRecentList } from './StudioHubRecentList';
import { StudioHubCommunitySection } from './StudioHubCommunitySection';
import { StudioHubSidebar, type StudioHubSection } from './StudioHubSidebar';
import { useStudioHubProjects, type ProjectSourceFilter } from './useStudioHubProjects';

export interface StudioHubProps {
  onOpenMap?: (mapId: string) => void;
  onCreateFromTemplate?: (template: StudioTemplateDefinition) => void;
  onCreateBlank?: () => void;
  onRequireAuth?: () => void;
  onBackToPortal?: () => void;
}

export const StudioHub: React.FC<StudioHubProps> = ({
  onOpenMap,
  onCreateFromTemplate,
  onCreateBlank,
  onRequireAuth,
  onBackToPortal
}) => {
  const { token, user } = useAuthStore();
  const theme = useThemeStore((s) => s.theme);
  const activePresetId = useThemeStore((s) => s.activePresetId);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const activePreset = getThemePreset(activePresetId);

  const hubViewMode = useStudioPreferences((s) => s.hubViewMode);
  const hubSortBy = useStudioPreferences((s) => s.hubSortBy);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<ProjectSourceFilter>('all');
  const [activeSection, setActiveSection] = useState<StudioHubSection>('workspace');

  const {
    drafts, isLoadingDrafts, draftsError, isCreating, notice,
    fetchDrafts, handleCreateBlank, handleUseTemplate, handleImportMochi,
    handleRenameDraft, handleDuplicateDraft, handleExportDraft, handleDeleteDraft
  } = useStudioHubProjects({ token, onOpenMap, onCreateBlank, onCreateFromTemplate });

  const counts = useMemo(() => ({
    all: drafts.length,
    local: drafts.filter((d) => d.storageSource === 'local' || d.storageSource === 'synced').length,
    cloud: drafts.filter((d) => d.storageSource === 'cloud' || d.storageSource === 'synced').length,
    shared: drafts.filter((d) => Boolean(d.accessRole && d.accessRole !== 'owner')).length
  }), [drafts]);

  const filteredDrafts = useMemo(() => {
    const list = drafts.filter((d) => {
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
  }, [drafts, projectFilter, searchQuery, hubSortBy]);

  const showTemplates = activeSection === 'workspace' || activeSection === 'templates';
  const showProjects = activeSection === 'workspace' || activeSection === 'projects';
  const showCommunity = activeSection === 'community';

  return (
    <div
      data-testid="studio-hub-landing"
      onContextMenu={(event) => event.preventDefault()}
      className="h-full min-h-screen w-full bg-studio-bg text-studio-text flex overflow-hidden font-sans"
    >
      <StudioHubSidebar
        activeSection={activeSection}
        onSection={setActiveSection}
        projectFilter={projectFilter}
        onProjectFilter={setProjectFilter}
        counts={counts}
        isCreating={isCreating}
        onCreateBlank={() => void handleCreateBlank()}
        onImportMochi={() => void handleImportMochi()}
        theme={theme}
        presetName={activePreset.name}
        onToggleTheme={toggleTheme}
        username={user?.username}
        avatarUrl={user?.avatarUrl}
        onRequireAuth={onRequireAuth}
        onBackToPortal={onBackToPortal}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-studio-bg">
        <div className="h-13 px-5 py-2 border-b border-studio-border/70 bg-studio-ribbon/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm font-bold tracking-tight text-studio-text truncate">
              {activeSection === 'templates'
                ? 'Starter Templates'
                : activeSection === 'projects'
                  ? 'Project Files'
                  : activeSection === 'community'
                    ? 'Community Groups'
                    : 'Experience Hub'}
            </span>
            <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-studio-panel border border-studio-border/80 text-studio-muted shrink-0">
              {filteredDrafts.length} projects
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-studio-muted" />
              <input
                type="text"
                data-testid="template-search-input"
                placeholder="Filter projects & templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-44 sm:w-56 px-3 py-1.5 ps-8 text-xs rounded-lg bg-studio-panel border border-studio-border/80 text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent transition-colors"
              />
            </div>

            <div className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg bg-studio-panel border border-studio-border/80">
              {(['all', 'local', 'cloud', 'shared'] as ProjectSourceFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setProjectFilter(f)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                    projectFilter === f
                      ? 'bg-studio-accent text-studio-on-accent font-semibold'
                      : 'text-studio-muted hover:text-studio-text'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort projects"
              data-testid="hub-sort-select"
              value={hubSortBy}
              onChange={(e) => updatePreferences({ hubSortBy: e.target.value as HubSortKey })}
              className="hidden sm:block px-2.5 py-1.5 rounded-lg text-xs font-medium bg-studio-panel border border-studio-border/80 text-studio-text focus:outline-none focus:border-studio-accent"
            >
              <option value="updated">Recent</option>
              <option value="name">Name A-Z</option>
              <option value="parts">Most Parts</option>
              <option value="size">File Size</option>
            </select>

            <div className="flex items-center p-0.5 rounded-lg bg-studio-panel border border-studio-border/80">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={hubViewMode === 'grid'}
                data-testid="hub-view-grid-btn"
                onClick={() => updatePreferences({ hubViewMode: 'grid' })}
                className={`p-1 rounded-md transition-colors ${
                  hubViewMode === 'grid'
                    ? 'bg-studio-accent/20 text-studio-accent'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={hubViewMode === 'list'}
                data-testid="hub-view-list-btn"
                onClick={() => updatePreferences({ hubViewMode: 'list' })}
                className={`p-1 rounded-md transition-colors ${
                  hubViewMode === 'list'
                    ? 'bg-studio-accent/20 text-studio-accent'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {token && (
              <button
                type="button"
                data-testid="refresh-drafts-btn"
                onClick={() => void fetchDrafts()}
                disabled={isLoadingDrafts}
                title="Sync cloud projects"
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-studio-panel hover:bg-studio-card border border-studio-border/80 text-studio-muted hover:text-studio-text flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDrafts ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">Refresh</span>
              </button>
            )}
          </div>
        </div>

        <main className="flex-1 overflow-y-auto studio-scroll p-6 space-y-7">
          {notice && (
            <div className="px-3.5 py-2 rounded-xl bg-studio-panel border border-studio-accent/45 text-xs font-medium text-studio-accent">
              {notice}
            </div>
          )}

          {showCommunity && (
            <StudioHubCommunitySection
              onOpenMap={onOpenMap}
              onRequireAuth={onRequireAuth}
            />
          )}

          {showTemplates && (
            <section data-testid="template-chooser-section">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-studio-text">
                    Start with a Template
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
                onUseTemplate={handleUseTemplate}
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
                    Recent Experiences &amp; Project Files
                  </h2>
                  <p className="text-xs text-studio-muted mt-0.5">
                    Your saved worlds, snapshots, and synced cloud projects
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
                onCreateNew={() => void handleCreateBlank()}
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
