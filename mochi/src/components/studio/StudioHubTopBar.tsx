// Top toolbar of the Studio Hub: section title, active group chip, project counter,
// search box, source filter chips, sort selector, view-mode toggle, and cloud refresh.

import React from 'react';
import { LayoutGrid, List, RefreshCw, Search, User, Users, X } from 'lucide-react';
import type { HubSortKey, HubViewMode } from '../../store/useStudioPreferences';
import type { StudioHubSection } from './StudioHubSidebar';
import type { StudioWorkspaceMode } from './StudioHubWorkspaceSwitcher';
import type { ProjectSourceFilter } from './useStudioHubProjects';

export interface StudioHubTopBarProps {
  activeSection: StudioHubSection;
  workspaceMode?: StudioWorkspaceMode;
  activeGroupName?: string | null;
  onClearGroup?: () => void;
  count: number;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  projectFilter: ProjectSourceFilter;
  onProjectFilter: (filter: ProjectSourceFilter) => void;
  hubSortBy: HubSortKey;
  onSortChange: (key: HubSortKey) => void;
  hubViewMode: HubViewMode;
  onViewModeChange: (mode: HubViewMode) => void;
  hasToken: boolean;
  isLoadingDrafts: boolean;
  onRefresh: () => void;
  /** Active Theme Pack name, exposed as a quick dark/light toggle in the Hub header. */
  presetName: string;
  onToggleTheme: () => void;
}

export const StudioHubTopBar: React.FC<StudioHubTopBarProps> = ({
  activeSection,
  workspaceMode = 'personal',
  activeGroupName,
  onClearGroup,
  count,
  searchQuery,
  onSearchQueryChange,
  projectFilter,
  onProjectFilter,
  hubSortBy,
  onSortChange,
  hubViewMode,
  onViewModeChange,
  hasToken,
  isLoadingDrafts,
  onRefresh,
  presetName,
  onToggleTheme
}) => {
  const showProjectTools = activeSection === 'workspace' || activeSection === 'projects' || activeSection === 'templates';
  const title =
    activeSection === 'templates'
      ? 'Starter Templates'
      : activeSection === 'projects'
        ? 'Project Files'
        : activeSection === 'analytics'
          ? 'Creator Analytics & Monetization'
          : activeSection === 'community'
            ? 'Community Groups'
            : activeSection === 'account'
              ? 'Account & Settings'
              : 'Experience Hub';

  return (
    <div className="studio-hub-header h-14 px-6 border-b border-studio-border bg-studio-ribbon/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-base font-bold tracking-tight text-studio-text truncate">{title}</span>
        {workspaceMode === 'group' && activeGroupName ? (
          <button
            type="button"
            onClick={onClearGroup}
            title="Back to personal workspace"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-studio-accent/18 border border-studio-accent/40 text-xs font-bold text-studio-accent hover:bg-studio-accent/25 transition-studio-transform duration-fast ease-studio-out shrink-0 max-w-[200px]"
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{activeGroupName}</span>
            <X className="w-3 h-3 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-studio-panel border border-studio-border text-xs font-semibold text-studio-muted shrink-0">
            <User className="w-3 h-3 text-studio-accent" aria-hidden="true" />
            <span>Personal</span>
          </span>
        )}
        {showProjectTools && (
          <span className="text-xs font-medium tabular-nums px-2.5 py-0.5 rounded-full bg-studio-panel border border-studio-border text-studio-muted shrink-0">
            {count} projects
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="studio-hub-theme-toggle"
          title={presetName}
          onClick={onToggleTheme}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-panel border border-studio-border text-xs font-semibold text-studio-muted hover:text-studio-text hover:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-studio-accent" aria-hidden="true" />
          <span className="max-w-[120px] truncate">{presetName}</span>
        </button>

        {showProjectTools && (
          <>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-studio-muted pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                data-testid="template-search-input"
                placeholder="Filter projects & templates..."
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                className="w-44 sm:w-56 px-3 py-1.5 ps-8 text-xs rounded-xl bg-studio-bg border border-studio-border text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent transition-studio-transform duration-fast ease-studio-out"
              />
            </div>

            <div className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-xl bg-studio-bg border border-studio-border">
              {(['all', 'local', 'cloud', 'shared'] as ProjectSourceFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onProjectFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize transition-studio-transform duration-fast ease-studio-out ${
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
              onChange={(e) => onSortChange(e.target.value as HubSortKey)}
              className="hidden sm:block px-2.5 py-1.5 rounded-xl text-xs font-medium bg-studio-panel border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent"
            >
              <option value="updated">Recent</option>
              <option value="name">Name A-Z</option>
              <option value="parts">Most Parts</option>
              <option value="size">File Size</option>
            </select>

            <div className="flex items-center p-0.5 rounded-xl bg-studio-bg border border-studio-border">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={hubViewMode === 'grid'}
                data-testid="hub-view-grid-btn"
                onClick={() => onViewModeChange('grid')}
                className={`p-1.5 rounded-lg transition-studio-transform duration-fast ease-studio-out ${
                  hubViewMode === 'grid'
                    ? 'bg-studio-accent/20 text-studio-accent'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={hubViewMode === 'list'}
                data-testid="hub-view-list-btn"
                onClick={() => onViewModeChange('list')}
                className={`p-1.5 rounded-lg transition-studio-transform duration-fast ease-studio-out ${
                  hubViewMode === 'list'
                    ? 'bg-studio-accent/20 text-studio-accent'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {hasToken && (
              <button
                type="button"
                data-testid="refresh-drafts-btn"
                onClick={onRefresh}
                disabled={isLoadingDrafts}
                title="Sync cloud projects"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDrafts ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span className="hidden md:inline">Refresh</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
