// Left desktop navigation rail for Mochi Studio Workbench Launcher.
// Includes duotone navigation icons, startup workspace mode selector, quick
// language switcher, theme pack toggle, and native engine status indicator.

import React from 'react';
import { ExternalLink, Moon, Plus, Sun, UserCircle2, Users } from 'lucide-react';
import { isTauri } from '../../native/tauriBridge';
import { useI18n } from '../../i18n/context';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { WORKSPACE_PRESETS, type WorkspacePresetId } from './layout/layoutPresets';
import { MochiBrandMark } from '../common/MochiBrandMark';
import { UserAvatar } from '../common/UserAvatar';
import { AccountSessionsStrip } from '../common/AccountSessionsStrip';
import {
  IconFolder,
  IconNavAssets,
  IconNavUpload,
  IconParticle,
  IconSvcDatabase
} from './icons';
import type { ProjectSourceFilter } from './useStudioHubProjects';

export type StudioHubSection = 'workspace' | 'templates' | 'projects' | 'community';

export interface StudioHubSidebarProps {
  activeSection: StudioHubSection;
  onSection: (section: StudioHubSection) => void;
  projectFilter: ProjectSourceFilter;
  onProjectFilter: (filter: ProjectSourceFilter) => void;
  counts: { all: number; local: number; cloud: number; shared: number };
  isCreating: boolean;
  onCreateBlank: () => void;
  onImportMochi: () => void;
  theme: string;
  presetName: string;
  onToggleTheme: () => void;
  username?: string | null;
  avatarUrl?: string | null;
  onRequireAuth?: () => void;
  onBackToPortal?: () => void;
}

const HUB_LANGS: { id: 'th' | 'en' | 'ja' | 'zh' | 'id'; label: string }[] = [
  { id: 'th', label: 'TH' },
  { id: 'en', label: 'EN' },
  { id: 'ja', label: 'JA' },
  { id: 'zh', label: 'ZH' },
  { id: 'id', label: 'ID' }
];

export const StudioHubSidebar: React.FC<StudioHubSidebarProps> = ({
  activeSection,
  onSection,
  projectFilter,
  onProjectFilter,
  counts,
  isCreating,
  onCreateBlank,
  onImportMochi,
  theme,
  presetName,
  onToggleTheme,
  username,
  avatarUrl,
  onRequireAuth,
  onBackToPortal
}) => {
  const native = isTauri();
  const { t, lang, setLang } = useI18n();
  const startupWorkspace = useStudioPreferences((s) => s.defaultStartupWorkspace);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const navBtn = (selected: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all border ${
      selected
        ? 'bg-studio-accent/15 border-studio-accent/45 text-studio-text shadow-sm'
        : 'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
    }`;

  return (
    <aside
      data-testid="studio-hub-sidebar"
      className="w-60 lg:w-64 shrink-0 bg-studio-ribbon border-e border-studio-border/80 flex flex-col justify-between p-3 select-none"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 px-1.5 pt-1">
          <MochiBrandMark size={34} variant="studio" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold text-studio-text tracking-tight truncate">
                Mochi Studio
              </h1>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-studio-accent/15 text-studio-accent">
                26
              </span>
            </div>
            <p className="text-[11px] text-studio-muted truncate">
              {native ? 'Desktop Studio' : '3D Game Creator'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            data-testid="new-blank-project-btn"
            disabled={isCreating}
            onClick={onCreateBlank}
            className="w-full px-3 py-2 rounded-lg text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isCreating ? 'Creating...' : 'New Blank Project'}</span>
          </button>
          <button
            type="button"
            data-testid="open-mochi-file-btn"
            onClick={onImportMochi}
            className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border/80 hover:border-studio-accent/50 text-studio-text flex items-center justify-center gap-1.5 transition-colors"
          >
            <IconFolder className="w-4 h-4" />
            <span>Open .mochi</span>
          </button>
        </div>

        <nav className="space-y-1 pt-2 border-t border-studio-border/60">
          <button
            type="button"
            onClick={() => { onSection('workspace'); onProjectFilter('all'); }}
            className={navBtn(activeSection === 'workspace' && projectFilter === 'all')}
          >
            <span className="flex items-center gap-2">
              <IconNavAssets className="w-4 h-4" />
              <span>Workbench</span>
            </span>
            <span className="px-1.5 py-[1px] rounded-full bg-studio-bg text-[10px] tabular-nums text-studio-muted">{counts.all}</span>
          </button>
          <button
            type="button"
            onClick={() => { onSection('projects'); onProjectFilter('local'); }}
            className={navBtn(projectFilter === 'local')}
          >
            <span className="flex items-center gap-2">
              <IconSvcDatabase className="w-4 h-4" />
              <span>Saved on Device</span>
            </span>
            <span className="px-1.5 py-[1px] rounded-full bg-studio-bg text-[10px] tabular-nums text-studio-muted">{counts.local}</span>
          </button>
          <button
            type="button"
            onClick={() => { onSection('projects'); onProjectFilter('cloud'); }}
            className={navBtn(projectFilter === 'cloud')}
          >
            <span className="flex items-center gap-2">
              <IconNavUpload className="w-4 h-4" />
              <span>Cloud Projects</span>
            </span>
            <span className="px-1.5 py-[1px] rounded-full bg-studio-bg text-[10px] tabular-nums text-studio-muted">{counts.cloud}</span>
          </button>
          <button
            type="button"
            onClick={() => onSection('templates')}
            className={navBtn(activeSection === 'templates')}
          >
            <span className="flex items-center gap-2">
              <IconParticle className="w-4 h-4" />
              <span>Starter Templates</span>
            </span>
          </button>
          <button
            type="button"
            data-testid="hub-nav-community"
            onClick={() => onSection('community')}
            className={navBtn(activeSection === 'community')}
          >
            <span className="flex items-center gap-2">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>{t.team.communityNavLabel}</span>
            </span>
          </button>
        </nav>

        <div className="pt-2 border-t border-studio-border/60 space-y-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-studio-muted px-1">Startup Workspace Mode</span>
            <select
              aria-label="Startup workspace mode"
              data-testid="hub-startup-workspace-select"
              value={startupWorkspace}
              onChange={(e) => updatePreferences({ defaultStartupWorkspace: e.target.value as WorkspacePresetId })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-studio-panel border border-studio-border/80 text-xs font-medium text-studio-text focus:outline-none focus:border-studio-accent"
            >
              {WORKSPACE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-2 pt-3 border-t border-studio-border/60">
        <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-studio-panel border border-studio-border/70">
          {HUB_LANGS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={lang === item.id}
              onClick={() => setLang(item.id)}
              className={`flex-1 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                lang === item.id
                  ? 'bg-studio-accent/20 text-studio-accent'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="studio-hub-theme-toggle"
          onClick={onToggleTheme}
          aria-label={`Switch theme (${presetName})`}
          title={presetName}
          className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border/80 text-studio-text flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-1.5">
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-studio-accent" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-studio-warning" />
            )}
            <span>Theme</span>
          </span>
          <span className="text-[11px] text-studio-muted truncate max-w-[110px]">
            {presetName}
          </span>
        </button>

        {username ? (
          <div className="space-y-2">
            <div className="px-2.5 py-1.5 rounded-lg bg-studio-panel border border-studio-border/80 flex items-center gap-2 text-xs text-studio-text">
              <UserAvatar name={username} avatarUrl={avatarUrl} size="xs" online tone="studio" />
              <span className="truncate font-semibold">{username}</span>
            </div>
            <AccountSessionsStrip compact tone="studio" />
          </div>
        ) : (
          onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border/80 text-studio-muted hover:text-studio-text flex items-center justify-center gap-1.5 transition-colors"
            >
              <UserCircle2 className="w-3.5 h-3.5" />
              <span>{t.studio.authGateSignIn}</span>
            </button>
          )
        )}

        {!native && onBackToPortal && (
          <button
            type="button"
            onClick={onBackToPortal}
            className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-studio-muted hover:text-studio-text hover:bg-studio-card/60 flex items-center justify-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Open Player Portal</span>
          </button>
        )}
      </div>
    </aside>
  );
};
