// Sleek, borderless vertical left activity rail for Mochi Studio workspace.
// Concise non-truncating labels, custom duotone icons, and a crisp start-edge
// active indicator pill mirror modern 3D creative tools.

import {
  Folder as IconFolder, FolderOpen as IconNavAssets, Layers3 as IconNavElements,
  ListTree as IconNavExplorer, Map as IconNavMap, SquareTerminal as IconNavOutput,
  SlidersHorizontal as IconNavProperties, FileCode2 as IconNavScripts, Palette as IconNavTheme,
  Upload as IconNavUpload, Globe as IconSvcWorkspace
} from 'lucide-react';
import React from 'react';
import { useStudioCopy } from '../useStudioCopy';
import { IconModels, IconLandscape, IconSwatches } from '@/design-system/studio/icons/StudioLibraryIcons';
import type { StudioPanelName } from './ribbonTypes';
import type { StudioToolboxTab } from './StudioToolboxPanel';

export interface StudioToolboxTabMeta {
  id: StudioToolboxTab;
  label: string;
  fullTitle: string;
  icon: React.ReactNode;
}

const navSz = 'w-5 h-5';
const utilSz = 'w-[17px] h-[17px]';

export const STUDIO_TOOLBOX_TABS: StudioToolboxTabMeta[] = [
  { id: 'map', label: 'Map', fullTitle: 'Templates & Map Blueprints', icon: <IconNavMap className={navSz} /> },
  { id: 'insert', label: 'Parts', fullTitle: 'Elements & 3D Parts', icon: <IconNavElements className={navSz} /> },
  { id: 'models', label: 'Models', fullTitle: '3D Models Library (Drag to Scene)', icon: <IconModels className={navSz} /> },
  { id: 'terrain', label: 'Terrain', fullTitle: 'Terrain Sculpt & Biomes', icon: <IconLandscape className={navSz} /> },
  { id: 'materials', label: 'Material', fullTitle: 'Materials & Textures', icon: <IconSwatches className={navSz} /> },
  { id: 'import', label: 'Upload', fullTitle: 'Uploads & Import GLB', icon: <IconNavUpload className={navSz} /> },
  { id: 'assets', label: 'Assets', fullTitle: 'My Asset Library', icon: <IconNavAssets className={navSz} /> },
  { id: 'community', label: 'Public', fullTitle: 'Community Prefabs', icon: <IconSvcWorkspace className={navSz} /> },
  { id: 'scripts', label: 'Scripts', fullTitle: 'Server Scripts', icon: <IconNavScripts className={navSz} /> }
];

const UTILITY_DOCKS: { id: Exclude<StudioPanelName, 'toolbox'>; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'explorer', label: 'Layers (Explorer)', shortLabel: 'Layers', icon: <IconNavExplorer className={utilSz} /> },
  { id: 'properties', label: 'Properties', shortLabel: 'Props', icon: <IconNavProperties className={utilSz} /> },
  { id: 'output', label: 'Output', shortLabel: 'Logs', icon: <IconNavOutput className={utilSz} /> }
];

export interface StudioActivityRailProps {
  activeTab: StudioToolboxTab;
  toolboxOpen: boolean;
  panels: Record<StudioPanelName, boolean>;
  onSelectToolboxTab: (tab: StudioToolboxTab) => void;
  onTogglePanel: (panel: StudioPanelName) => void;
  onOpenProjectManager?: () => void;
  onOpenCustomizer?: () => void;
}

export const StudioActivityRail: React.FC<StudioActivityRailProps> = ({
  activeTab,
  toolboxOpen,
  panels,
  onSelectToolboxTab,
  onTogglePanel,
  onOpenProjectManager,
  onOpenCustomizer
}) => {
  const t = useStudioCopy();
  const labels = {
    map: t.railMap, insert: t.railParts, models: t.railModels, terrain: t.railTerrain,
    materials: t.railMaterials, assets: t.railAssets, community: t.railCommunity,
    scripts: t.railScripts, import: t.railImport, market: t.marketSearchTitle,
    explorer: t.railLayers, properties: t.railProps, output: t.railLogs
  };
  const handleToolClick = (tabId: StudioToolboxTab) => {
    if (toolboxOpen && activeTab === tabId) {
      onTogglePanel('toolbox');
      return;
    }
    onSelectToolboxTab(tabId);
  };

  return (
    <aside
      aria-label="Studio tools rail"
      data-testid="studio-activity-rail"
      className="studio-tools-rail w-12 shrink-0 h-full bg-studio-ribbon flex flex-col items-center justify-between py-2 px-1 select-none"
    >
      <nav
        aria-label="Toolbox sections"
        className="flex-1 min-h-0 w-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col items-center gap-0.5"
      >
        {STUDIO_TOOLBOX_TABS.map((item) => {
          const isActive = toolboxOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`studio-rail-${item.id}`}
              aria-pressed={isActive} aria-label={labels[item.id]}
              title={isActive ? `${item.fullTitle} (click to close)` : item.fullTitle}
              onClick={() => handleToolClick(item.id)}
              className={`group relative w-full py-1.5 px-0.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out ${
                isActive
                  ? 'bg-studio-accent/15 text-studio-text'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute start-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-studio-accent"
                />
              )}
              <span className="transition-studio-transform duration-fast ease-studio-out group-hover:scale-105">
                {item.icon}
              </span>
              <span
                className={`text-[9.5px] leading-none tracking-tight whitespace-nowrap ${
                  isActive ? 'font-bold text-studio-text' : 'font-medium'
                }`}
              >
                {labels[item.id]}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 w-full pt-2 mt-1 flex flex-col items-center gap-0.5">
        {onOpenProjectManager && (
          <button
            type="button"
            data-testid="studio-rail-projects"
            aria-label="Projects"
            title="Projects & Snapshots"
            onClick={onOpenProjectManager}
            className="w-full py-1.5 rounded-lg text-studio-muted hover:text-studio-text hover:bg-studio-card/70 flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconFolder className={utilSz} />
            <span className="text-[9px] font-medium leading-none">{t.railProjects}</span>
          </button>
        )}

        {UTILITY_DOCKS.map((dock) => {
          const open = panels[dock.id];
          return (
            <button
              key={dock.id}
              type="button"
              data-testid={`studio-rail-dock-${dock.id}`}
              aria-pressed={open}
              aria-label={`Toggle ${dock.label}`}
              title={`${open ? 'Hide' : 'Show'} ${dock.label}`}
              onClick={() => onTogglePanel(dock.id)}
              className={`relative w-full py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out ${
                open
                  ? 'bg-studio-accent/15 text-studio-text'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
              }`}
            >
              {open && (
                <span
                  aria-hidden="true"
                  className="absolute start-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-studio-accent"
                />
              )}
              {dock.icon}
              <span className="text-[9px] font-medium leading-none">{labels[dock.id]}</span>
            </button>
          );
        })}

        {onOpenCustomizer && (
          <button
            type="button"
            data-testid="studio-rail-customizer"
            aria-label="Customize Workspace"
            title="Customize Workspace & Theme"
            onClick={onOpenCustomizer}
            className="w-full py-1.5 rounded-lg text-studio-muted hover:text-studio-text hover:bg-studio-card/70 flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconNavTheme className={utilSz} />
            <span className="text-[9px] font-medium leading-none">{t.railTheme}</span>
          </button>
        )}
      </div>
    </aside>
  );
};
