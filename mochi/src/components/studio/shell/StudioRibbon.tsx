// Studio ribbon: tab strip plus elevated duotone group tray for the active tab.

import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { StudioRibbonActions, StudioRibbonTab } from './ribbonTypes';
import {
  AnalyticsGroups,
  AnimationGroups,
  HomeGroups,
  ModelGroups,
  PublishGroups,
  ScriptGroups,
  TerrainGroups,
  UiGroups
} from './ribbonGroups';

export type { StudioRibbonActions, StudioRibbonTab, StudioPanelName } from './ribbonTypes';
export { DEFAULT_PANELS } from './ribbonTypes';

const TABS: { id: StudioRibbonTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'model', label: 'Model' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'script', label: 'Script' },
  { id: 'animation', label: 'Animation' },
  { id: 'ui', label: 'UI Editor' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'publish', label: 'Publish' }
];

const GROUPS: Record<StudioRibbonTab, React.FC<{ a: StudioRibbonActions }>> = {
  home: HomeGroups,
  model: ModelGroups,
  terrain: TerrainGroups,
  script: ScriptGroups,
  animation: AnimationGroups,
  ui: UiGroups,
  analytics: AnalyticsGroups,
  publish: PublishGroups
};

export const StudioRibbon: React.FC<{
  activeTab: StudioRibbonTab;
  onTab: (tab: StudioRibbonTab) => void;
  actions: StudioRibbonActions;
  compact?: boolean;
  onToggleCompact?: () => void;
}> = ({ activeTab, onTab, actions, compact = false, onToggleCompact }) => {
  const Groups = GROUPS[activeTab];
  return (
    <div className="bg-studio-ribbon/95 border-b border-studio-border/55 shrink-0 animate-studio-fade-in">
      <div className="studio-ribbon-tabs flex items-center gap-0.5 px-2.5 border-b border-studio-border/35">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTab(tab.id)}
            data-testid={`studio-ribbon-tab-${tab.id}`}
            className={`px-3 h-full rounded-t-md font-semibold border-b-2 transition-studio-transform duration-fast ease-studio-out ${
              activeTab === tab.id
                ? 'text-studio-text border-studio-accent bg-studio-card/60'
                : 'text-studio-muted border-transparent hover:text-studio-text hover:bg-studio-card/35'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <div className="ms-auto flex items-center gap-2 pe-1">
          <span className="text-[11px] font-medium text-studio-muted/65 hidden md:inline">
            Mochi Studio
          </span>
          {onToggleCompact && (
            <button
              type="button"
              data-testid="studio-ribbon-compact-toggle"
              onClick={onToggleCompact}
              title={compact ? 'Expand ribbon tools' : 'Collapse ribbon tools for larger 3D viewport'}
              aria-label={compact ? 'Expand ribbon' : 'Collapse ribbon'}
              className="p-1 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/60 transition-studio-transform duration-fast ease-studio-out"
            >
              {compact ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {!compact && (
        <div key={activeTab} className="flex items-stretch gap-0.5 px-2 py-1.5 bg-studio-surface/45 overflow-x-auto studio-scroll animate-studio-fade-in">
          <Groups a={actions} />
        </div>
      )}
    </div>
  );
};
