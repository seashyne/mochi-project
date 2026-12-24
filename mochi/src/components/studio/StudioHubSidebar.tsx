// Left desktop navigation rail for Mochi Studio Workbench Launcher.
// Includes Workspace/Group Switcher, spacious navigation, startup workspace mode, and interactive footer.

import React from 'react';
import { BarChart3, Plus, Settings, Users } from 'lucide-react';
import { isTauri } from '../../native/tauriBridge';
import { useI18n } from '../../i18n/context';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import type { SocialGroup } from '../../store/socialTypes';
import { WORKSPACE_PRESETS, type WorkspacePresetId } from './layout/layoutPresets';
import { MochiBrandMark } from '../common/MochiBrandMark';
import { StudioHubWorkspaceSwitcher, type StudioWorkspaceMode } from './StudioHubWorkspaceSwitcher';
import { StudioHubSidebarFooter } from './StudioHubSidebarFooter';
import {
  IconFolder,
  IconNavAssets,
  IconNavUpload,
  IconParticle,
  IconSvcDatabase
} from '../../design-system/studio/icons';
import type { ProjectSourceFilter } from './useStudioHubProjects';

export type StudioHubSection = 'workspace' | 'templates' | 'projects' | 'analytics' | 'community' | 'account';

export interface StudioHubSidebarProps {
  activeSection: StudioHubSection;
  onSection: (section: StudioHubSection) => void;
  projectFilter: ProjectSourceFilter;
  onProjectFilter: (filter: ProjectSourceFilter) => void;
  counts: { all: number; local: number; cloud: number; shared: number };
  groups: SocialGroup[];
  workspaceMode: StudioWorkspaceMode;
  activeGroupId: string | null;
  onSelectMode: (mode: StudioWorkspaceMode) => void;
  onSelectGroup: (groupId: string | null) => void;
  isCreating: boolean;
  onCreateBlank: () => void;
  onImportMochi: () => void;
  theme: string;
  presetName: string;
  onToggleTheme: () => void;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  onRequireAuth?: () => void;
  onOpenAuthMode?: (mode: 'signin' | 'signup') => void;
  onBackToPortal?: () => void;
}

export const StudioHubSidebar: React.FC<StudioHubSidebarProps> = ({
  activeSection, onSection, projectFilter, onProjectFilter, counts, groups, workspaceMode, activeGroupId, onSelectMode, onSelectGroup,
  isCreating, onCreateBlank, onImportMochi, theme, presetName, onToggleTheme,
  username, displayName, avatarUrl, onRequireAuth, onOpenAuthMode, onBackToPortal
}) => {
  const native = isTauri();
  const { t } = useI18n();
  const startupWorkspace = useStudioPreferences((s) => s.defaultStartupWorkspace);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const navBtn = (selected: boolean) =>
    `relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13.5px] font-semibold transition-studio-transform duration-fast ease-studio-out ${
      selected
        ? 'studio-nav-active bg-studio-accent/15 text-studio-text font-bold'
        : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
    }`;

  return (
    <aside
      data-testid="studio-hub-sidebar"
      className="w-72 shrink-0 bg-studio-ribbon border-e border-studio-border/80 flex flex-col justify-between p-4 select-none overflow-y-auto studio-scroll"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 px-1 pt-0.5">
          <MochiBrandMark size={38} variant="studio" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-studio-text tracking-tight truncate">Mochi Studio</h1>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-studio-accent/18 text-studio-accent">26</span>
            </div>
            <p className="text-xs text-studio-muted truncate">{native ? 'Desktop Studio' : '3D Game Creator'}</p>
          </div>
        </div>

        <StudioHubWorkspaceSwitcher
          username={username}
          displayName={displayName}
          avatarUrl={avatarUrl}
          groups={groups}
          workspaceMode={workspaceMode}
          activeGroupId={activeGroupId}
          onSelectMode={(mode) => {
            onSelectMode(mode);
            if (mode === 'personal' && activeSection === 'account') onSection('workspace');
          }}
          onSelectGroup={(gid) => {
            onSelectGroup(gid);
            if (activeSection === 'account') onSection('workspace');
          }}
          onOpenCommunity={() => onSection('community')}
          onOpenAccount={() => onSection('account')}
        />

        <div className="space-y-2">
          <button
            type="button"
            data-testid="new-blank-project-btn"
            disabled={isCreating}
            onClick={onCreateBlank}
            className="w-full px-4 py-2.5 rounded-xl text-sm font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center justify-center gap-2 transition-studio-transform duration-fast ease-studio-out disabled:opacity-50 shadow-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>
              {isCreating
                ? 'Creating...'
                : workspaceMode === 'group' && activeGroupId
                  ? t.team.communityNewGameBtn
                  : 'New Blank Project'}
            </span>
          </button>
          <button
            type="button"
            data-testid="open-mochi-file-btn"
            onClick={onImportMochi}
            className="w-full px-4 py-2 rounded-xl text-sm font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border hover:border-studio-accent/50 text-studio-text flex items-center justify-center gap-2 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconFolder className="w-4 h-4" />
            <span>Open .mochi</span>
          </button>
        </div>

        <nav aria-label="Studio Hub" className="space-y-1 pt-3 border-t border-studio-border/60">
          <button type="button" onClick={() => { onSection('workspace'); onProjectFilter('all'); }} className={navBtn(activeSection === 'workspace')}>
            <span className="flex items-center gap-2.5"><IconNavAssets className="w-4 h-4" /><span>Workbench</span></span>
            <span className="px-2 py-0.5 rounded-full bg-studio-bg text-xs tabular-nums text-studio-muted">{counts.all}</span>
          </button>
          <button type="button" onClick={() => { onSection('projects'); onProjectFilter('local'); }} className={navBtn(activeSection === 'projects' && projectFilter === 'local')}>
            <span className="flex items-center gap-2.5"><IconSvcDatabase className="w-4 h-4" /><span>Saved on Device</span></span>
            <span className="px-2 py-0.5 rounded-full bg-studio-bg text-xs tabular-nums text-studio-muted">{counts.local}</span>
          </button>
          <button type="button" onClick={() => { onSection('projects'); onProjectFilter('cloud'); }} className={navBtn(activeSection === 'projects' && projectFilter === 'cloud')}>
            <span className="flex items-center gap-2.5"><IconNavUpload className="w-4 h-4" /><span>Cloud Projects</span></span>
            <span className="px-2 py-0.5 rounded-full bg-studio-bg text-xs tabular-nums text-studio-muted">{counts.cloud}</span>
          </button>
          <button type="button" onClick={() => onSection('templates')} className={navBtn(activeSection === 'templates')}>
            <span className="flex items-center gap-2.5"><IconParticle className="w-4 h-4" /><span>Starter Templates</span></span>
          </button>
          <button type="button" data-testid="hub-nav-analytics" onClick={() => onSection('analytics')} className={navBtn(activeSection === 'analytics')}>
            <span className="flex items-center gap-2.5"><BarChart3 className="w-4 h-4" aria-hidden="true" /><span>{t.creatorPortal.monetizationTitle}</span></span>
          </button>
          <button type="button" data-testid="hub-nav-community" onClick={() => onSection('community')} className={navBtn(activeSection === 'community')}>
            <span className="flex items-center gap-2.5"><Users className="w-4 h-4" aria-hidden="true" /><span>{t.team.communityNavLabel}</span></span>
            {groups.length > 0 && <span className="px-2 py-0.5 rounded-full bg-studio-bg text-xs tabular-nums text-studio-muted">{groups.length}</span>}
          </button>
          <button type="button" data-testid="hub-nav-account" onClick={() => onSection('account')} className={navBtn(activeSection === 'account')}>
            <span className="flex items-center gap-2.5"><Settings className="w-4 h-4" aria-hidden="true" /><span>{t.team.accountSettingsNav}</span></span>
          </button>
        </nav>

        <div className="pt-3 border-t border-studio-border/60">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-studio-muted px-1">Startup Workspace Mode</span>
            <select
              aria-label="Startup workspace mode"
              data-testid="hub-startup-workspace-select"
              value={startupWorkspace}
              onChange={(e) => updatePreferences({ defaultStartupWorkspace: e.target.value as WorkspacePresetId })}
              className="w-full px-3 py-2 rounded-xl bg-studio-panel border border-studio-border text-sm font-medium text-studio-text focus:outline-none focus:border-studio-accent"
            >
              {WORKSPACE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <StudioHubSidebarFooter
        native={native}
        theme={theme}
        presetName={presetName}
        onToggleTheme={onToggleTheme}
        username={username}
        displayName={displayName}
        avatarUrl={avatarUrl}
        onOpenAccount={() => onSection('account')}
        onRequireAuth={onRequireAuth}
        onOpenAuthMode={onOpenAuthMode}
        onBackToPortal={onBackToPortal}
      />
    </aside>
  );
};
