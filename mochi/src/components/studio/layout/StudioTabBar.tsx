// Tab strip rendering tab buttons, active accent indicator, and close/drag handles.

import React from 'react';
import {
  IconFolder,
  IconNavAssets,
  IconNavExplorer,
  IconNavOutput,
  IconNavProperties,
  IconNavViewport
} from '@/design-system/studio/icons';
import { PANEL_METADATA } from './layoutDefaults';
import type { StudioPanelId } from './layoutTypes';

export interface StudioTabBarProps {
  paneId: string;
  tabs: StudioPanelId[];
  activeTabId: StudioPanelId;
  isMaximized?: boolean;
  onSelectTab: (panelId: StudioPanelId) => void;
  onCloseTab: (panelId: StudioPanelId) => void;
  onToggleMaximize?: () => void;
  onStartDragTab: (panelId: StudioPanelId, e: React.PointerEvent) => void;
}

const PANEL_ICONS: Record<StudioPanelId, React.ReactNode> = {
  viewport: <IconNavViewport className="w-4 h-4 shrink-0" />,
  toolbox: <IconNavAssets className="w-4 h-4 shrink-0" />,
  explorer: <IconNavExplorer className="w-4 h-4 shrink-0" />,
  properties: <IconNavProperties className="w-4 h-4 shrink-0" />,
  output: <IconNavOutput className="w-4 h-4 shrink-0" />,
  assets: <IconFolder className="w-4 h-4 shrink-0" />
};

export const StudioTabBar: React.FC<StudioTabBarProps> = ({
  tabs,
  activeTabId,
  isMaximized = false,
  onSelectTab,
  onCloseTab,
  onToggleMaximize,
  onStartDragTab
}) => {
  const tabElements = tabs.map((tab) => {
    const meta = PANEL_METADATA[tab] ?? {
      id: tab,
      title: tab,
      closable: true,
      minWidth: 160,
      minHeight: 100
    };
    const isActive = tab === activeTabId;

    return (
      <div
        key={tab}
        role="tab"
        tabIndex={0}
        aria-selected={isActive}
        data-testid={`studio-dock-tab-${tab}`}
        onClick={() => onSelectTab(tab)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectTab(tab);
          }
        }}
        onPointerDown={(e) => onStartDragTab(tab, e)}
        className={`group flex items-center gap-1.5 h-full px-3 text-[11.5px] cursor-pointer transition-studio-transform duration-fast ease-studio-out border-e border-studio-border/45 shrink-0 ${
          isActive
            ? 'bg-studio-panel text-studio-text border-t-2 border-studio-accent font-semibold'
            : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60 font-medium'
        }`}
      >
        {PANEL_ICONS[tab]}
        <span className="truncate max-w-[120px]">{meta.title}</span>

        {meta.closable && (
          <button
            type="button"
            role="button"
            aria-label={`Close ${meta.title}`}
            data-testid={`studio-dock-tab-close-${tab}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onCloseTab(tab);
            }}
            className="ms-1 p-0.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-card/80 opacity-60 group-hover:opacity-100 transition-studio-transform duration-fast ease-studio-out"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>
    );
  });

  const maxButton = onToggleMaximize ? (
    <button
      key="__maximize_pane"
      type="button"
      aria-label={isMaximized ? 'Restore pane' : 'Maximize pane'}
      title={isMaximized ? 'Restore split layout' : 'Maximize pane (double-click bar)'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggleMaximize();
      }}
      className={`ms-auto me-1 p-1 rounded-md transition-studio-transform duration-fast ease-studio-out shrink-0 ${
        isMaximized
          ? 'bg-studio-accent/20 text-studio-accent'
          : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
      }`}
    >
      {isMaximized ? (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <polyline points="4 14 10 14 10 20" />
          <polyline points="20 10 14 10 14 4" />
          <line x1="14" y1="10" x2="21" y2="3" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      ) : (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      )}
    </button>
  ) : null;

  return (
    <div
      role="tablist"
      onDoubleClick={() => onToggleMaximize?.()}
      className="studio-tabbar flex items-center bg-studio-ribbon border-b border-studio-border shrink-0 select-none px-1 overflow-x-auto min-w-0"
    >
      {maxButton ? [...tabElements, maxButton] : tabElements}
    </div>
  );
};
