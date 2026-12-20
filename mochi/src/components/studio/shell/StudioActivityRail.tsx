// Sleek, borderless vertical left activity rail for Mochi Studio workspace.
// Concise non-truncating labels, custom duotone icons, and a crisp start-edge
// active indicator pill mirror modern 3D creative tools.

import React from 'react';
import {
  IconBlock,
  IconFolder,
  IconNavAssets,
  IconNavElements,
  IconNavExplorer,
  IconNavMap,
  IconNavOutput,
  IconNavProperties,
  IconNavScripts,
  IconNavTheme,
  IconNavUpload,
  IconSvcMaterial,
  IconSvcWorkspace,
  IconTerrain
} from '../icons';
import type { StudioPanelName } from './ribbonTypes';
import type { StudioToolboxTab } from './StudioToolboxPanel';

export interface StudioToolboxTabMeta {
  id: StudioToolboxTab;
  label: string;
  fullTitle: string;
  icon: React.ReactNode;
}

const navSz = 'w-[18px] h-[18px]';
const utilSz = 'w-4 h-4';

export const STUDIO_TOOLBOX_TABS: StudioToolboxTabMeta[] = [
  { id: 'map', label: 'Map', fullTitle: 'Templates & Map Blueprints', icon: <IconNavMap className={navSz} /> },
  { id: 'insert', label: 'Parts', fullTitle: 'Elements & 3D Parts', icon: <IconNavElements className={navSz} /> },
  { id: 'models', label: 'Models', fullTitle: '3D Models Library (Drag to Scene)', icon: <IconBlock className={navSz} /> },
  { id: 'terrain', label: 'Terrain', fullTitle: 'Terrain Sculpt & Biomes', icon: <IconTerrain className={navSz} /> },
  { id: 'materials', label: 'Material', fullTitle: 'Materials & Textures', icon: <IconSvcMaterial className={navSz} /> },
  { id: 'import', label: 'Upload', fullTitle: 'Uploads & Import GLB', icon: <IconNavUpload className={navSz} /> },
  { id: 'assets', label: 'Assets', fullTitle: 'My Asset Library', icon: <IconNavAssets className={navSz} /> },
  { id: 'community', label: 'Public', fullTitle: 'Community Prefabs', icon: <IconSvcWorkspace className={navSz} /> },
  { id: 'scripts', label: 'Scripts', fullTitle: 'Server Scripts', icon: <IconNavScripts className={navSz} /> }
];

const UTILITY_DOCKS: { id: Exclude<StudioPanelName, 'toolbox'>; label: string; icon: React.ReactNode }[] = [
  { id: 'explorer', label: 'Layers (Explorer)', icon: <IconNavExplorer className={utilSz} /> },
  { id: 'properties', label: 'Properties', icon: <IconNavProperties className={utilSz} /> },
  { id: 'output', label: 'Output', icon: <IconNavOutput className={utilSz} /> }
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
      className="w-12 shrink-0 h-full bg-studio-ribbon flex flex-col items-center justify-between py-2 px-0.5 select-none"
    >
      <nav
        aria-label="Toolbox sections"
        className="flex-1 min-h-0 w-full overflow-y-auto studio-scroll flex flex-col items-center gap-1"
      >
        {STUDIO_TOOLBOX_TABS.map((item) => {
          const isActive = toolboxOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`studio-rail-${item.id}`}
              aria-pressed={isActive}
              title={isActive ? `${item.fullTitle} (click to close)` : item.fullTitle}
              onClick={() => handleToolClick(item.id)}
              className={`group relative w-11 py-1.5 px-0.5 rounded-[var(--studio-radius-control)] flex flex-col items-center justify-center gap-1 transition-studio-transform duration-fast ease-studio-out ${
                isActive
                  ? 'bg-studio-accent/16 text-studio-text'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/65'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute start-0 top-2 bottom-2 w-[3px] rounded-full bg-studio-accent"
                />
              )}
              <span
                className={`transition-studio-transform duration-fast ease-studio-out ${
                  isActive ? 'scale-105' : 'opacity-85 group-hover:opacity-100 group-hover:scale-105'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[9px] leading-none tracking-tight whitespace-nowrap ${
                  isActive ? 'font-semibold text-studio-text' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 w-full pt-2 flex flex-col items-center gap-1">
        {onOpenProjectManager && (
          <button
            type="button"
            data-testid="studio-rail-projects"
            aria-label="Projects"
            title="Projects & Snapshots"
            onClick={onOpenProjectManager}
            className="w-9 h-8 rounded-[var(--studio-radius-control)] flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-studio-card/65 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconFolder className={utilSz} />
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
              className={`relative w-9 h-8 rounded-[var(--studio-radius-control)] flex items-center justify-center transition-studio-transform duration-fast ease-studio-out ${
                open
                  ? 'bg-studio-accent/16 opacity-100'
                  : 'opacity-55 hover:opacity-100 hover:bg-studio-card/65'
              }`}
            >
              {open && (
                <span
                  aria-hidden="true"
                  className="absolute start-0 top-2 bottom-2 w-[2.5px] rounded-full bg-studio-accent"
                />
              )}
              {dock.icon}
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
            className="w-9 h-8 rounded-[var(--studio-radius-control)] flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-studio-card/65 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconNavTheme className={utilSz} />
          </button>
        )}
      </div>
    </aside>
  );
};
