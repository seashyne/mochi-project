// Mochi Studio Experience Hub Landing View
// Template chooser, unified Local Disk + Cloud project file manager, and `.mochi` file import.

import React, { useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, Moon, Sun } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useThemeStore } from '../../store/useThemeStore';
import { getThemePreset } from '../../theme/themeCatalog';
import { STUDIO_TEMPLATES, StudioTemplateDefinition } from './templates/studioTemplates';
import { StudioHubTemplates } from './StudioHubTemplates';
import { StudioHubRecentList } from './StudioHubRecentList';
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
  onBackToPortal
}) => {
  const { token } = useAuthStore();
  const theme = useThemeStore((s) => s.theme);
  const activePresetId = useThemeStore((s) => s.activePresetId);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const activePreset = getThemePreset(activePresetId);
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<ProjectSourceFilter>('all');

  const {
    drafts, isLoadingDrafts, draftsError, isCreating, notice,
    fetchDrafts, handleCreateBlank, handleUseTemplate, handleImportMochi,
    handleRenameDraft, handleDuplicateDraft, handleExportDraft, handleDeleteDraft
  } = useStudioHubProjects({ token, onOpenMap, onCreateBlank, onCreateFromTemplate });

  const filteredDrafts = useMemo(() => {
    return drafts.filter((d) => {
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
  }, [drafts, projectFilter, searchQuery]);

  return (
    <div
      data-testid="studio-hub-landing"
      className="min-h-screen bg-studio-bg text-studio-text flex flex-col font-sans"
    >
      <header className="bg-studio-ribbon border-b border-studio-border px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBackToPortal && (
              <button
                type="button"
                onClick={onBackToPortal}
                title="Back to Mochi website"
                className="px-2.5 py-1.5 rounded-lg bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text transition-colors flex items-center gap-1.5 text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Website</span>
              </button>
            )}
            <div className="w-9 h-9 rounded-lg bg-studio-accent/10 border border-studio-accent/30 flex items-center justify-center text-studio-accent">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l-2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l-2-1v-2.5" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-studio-text tracking-tight">Mochi Studio</h1>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-studio-panel border border-studio-border text-studio-accent">
                  Experience Hub
                </span>
              </div>
              <p className="text-xs text-studio-muted">
                Create, manage project files, and publish 3D multiplayer worlds
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <input
                type="text"
                data-testid="template-search-input"
                placeholder="Search templates & projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-44 sm:w-56 px-3 py-1.5 ps-8 text-xs rounded-lg bg-studio-panel border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent focus:ring-1 focus:ring-studio-accent transition-colors"
              />
              <svg className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-studio-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <button
              type="button"
              data-testid="studio-hub-theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch theme (${activePreset.name})`}
              title={activePreset.name}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border hover:border-studio-accent/60 text-studio-text flex items-center gap-1.5 transition-colors"
            >
              {theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5 text-studio-accent" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-studio-warning" />
              )}
              <span className="hidden md:inline">{activePreset.name}</span>
            </button>

            <button
              type="button"
              data-testid="open-mochi-file-btn"
              onClick={() => void handleImportMochi()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border hover:border-studio-accent/60 text-studio-text flex items-center gap-1.5 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-studio-accent" />
              <span>Open .mochi</span>
            </button>

            <button
              type="button"
              data-testid="new-blank-project-btn"
              disabled={isCreating}
              onClick={() => void handleCreateBlank()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm focus:outline-none focus:ring-2 focus:ring-studio-accent/40"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>{isCreating ? 'Creating...' : 'New Blank Project'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-8">
        {notice && (
          <div className="px-3 py-2 rounded-lg bg-studio-panel border border-studio-accent/40 text-xs text-studio-accent font-medium">
            {notice}
          </div>
        )}

        <section data-testid="template-chooser-section">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-studio-text">
                Start with a Template
              </h2>
              <p className="text-xs text-studio-muted mt-0.5">
                Jumpstart your creation with pre-configured mechanics and environments
              </p>
            </div>
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="text-xs text-studio-muted hover:text-studio-text transition-colors">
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

        <section data-testid="recent-drafts-section">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-studio-text">
                Recent Experiences &amp; Project Files
              </h2>
              <p className="text-xs text-studio-muted mt-0.5">
                Manage local disk projects, cloud drafts, and imported .mochi worlds
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-studio-panel border border-studio-border">
                {(['all', 'local', 'cloud', 'shared'] as ProjectSourceFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setProjectFilter(f)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize transition-colors ${
                      projectFilter === f
                        ? 'bg-studio-accent text-studio-on-accent'
                        : 'text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {token && (
                <button
                  type="button"
                  data-testid="refresh-drafts-btn"
                  onClick={() => void fetchDrafts()}
                  disabled={isLoadingDrafts}
                  className="text-xs text-studio-muted hover:text-studio-text px-2 py-1 rounded bg-studio-panel border border-studio-border hover:border-studio-muted transition-colors disabled:opacity-50"
                >
                  Refresh
                </button>
              )}
            </div>
          </div>
          <StudioHubRecentList
            drafts={filteredDrafts}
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
      </main>
    </div>
  );
};
