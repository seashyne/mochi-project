// Studio ribbon: tab strip plus elevated duotone group tray for the active tab.

import React from 'react';
import { useStudioCopy } from '../useStudioCopy';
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

const TABS: StudioRibbonTab[] = ['home', 'model', 'terrain', 'script', 'animation', 'ui', 'analytics', 'publish'];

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
  const t = useStudioCopy();
  const titles = { home: t.tabHome, model: t.tabModel, terrain: t.tabTerrain, script: t.tabScript,
    ui: t.tabUi, animation: t.tabAnimation, analytics: t.tabAnalytics, publish: t.tabPublish };
  const Groups = GROUPS[activeTab];
  return (
    <div className="bg-studio-ribbon border-b border-studio-border/60 shrink-0 animate-studio-fade-in">
      <div className="studio-ribbon-tabs overflow-x-auto [scrollbar-width:none] flex items-center gap-0.5 px-3 h-8 border-b border-studio-border/40">
        {TABS.map((tab) => (
          <button
            key={tab}
            aria-pressed={activeTab === tab}
            type="button"
            onClick={() => {
              onTab(tab);
              if (tab === 'terrain') actions.onOpenToolboxTab?.('terrain');
            }}
            data-testid={`studio-ribbon-tab-${tab}`}
            className={`studio-command shrink-0 h-full px-3 text-[11.5px] font-semibold border-b-2 transition-studio-transform duration-fast ease-studio-out flex items-center ${
              activeTab === tab
                ? 'border-studio-accent bg-studio-card/60 text-studio-text'
                : 'border-transparent text-studio-muted hover:bg-studio-card hover:text-studio-text'
            }`}
          >
            {titles[tab]}
          </button>
        ))}
        <div className="ms-auto flex items-center gap-1.5 pe-1">
          {onToggleCompact && (
            <button
              type="button"
              data-testid="studio-ribbon-compact-toggle"
              onClick={onToggleCompact}
              title={compact ? 'Expand ribbon tools' : 'Collapse ribbon tools for larger 3D viewport'}
              aria-label={compact ? 'Expand ribbon' : 'Collapse ribbon'}
              className="p-1 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/80 transition-studio-transform duration-fast ease-studio-out"
            >
              {compact ? <ChevronDown className="w-3.5 h-3.5" strokeWidth={2.2} /> : <ChevronUp className="w-3.5 h-3.5" strokeWidth={2.2} />}
            </button>
          )}
        </div>
      </div>

      {!compact && (
        <div key={activeTab} className="studio-tool-tray flex items-stretch gap-1 px-3 py-1.5 bg-studio-surface/90 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden animate-studio-fade-in">
          <Groups a={actions} />
        </div>
      )}
    </div>
  );
};
