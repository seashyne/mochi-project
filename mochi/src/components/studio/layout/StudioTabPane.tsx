// Leaf tab pane container rendering the tab strip and the active panel content.

import React from 'react';
import { useStudioLayoutContext } from './StudioLayoutContext';
import { StudioTabBar } from './StudioTabBar';
import type { TabPaneNode } from './layoutTypes';

export interface StudioTabPaneProps {
  pane: TabPaneNode;
}

export const StudioTabPane: React.FC<StudioTabPaneProps> = ({ pane }) => {
  const {
    slots,
    selectTab,
    closePanel,
    startDrag,
    registerPaneRect,
    maximizedPaneId,
    toggleMaximizePane,
    chromelessViewport
  } = useStudioLayoutContext();
  const isMaximized = maximizedPaneId === pane.id;
  const hideChrome = Boolean(chromelessViewport && pane.activeTabId === 'viewport');

  return (
    <div
      ref={(el) => registerPaneRect(pane.id, el)}
      data-pane-id={pane.id}
      className={
        hideChrome
          ? 'flex flex-col flex-1 min-w-0 min-h-0 h-full w-full bg-studio-bg overflow-hidden'
          : 'flex flex-col flex-1 min-w-0 min-h-0 h-full w-full bg-studio-panel overflow-hidden border border-studio-border/40'
      }
    >
      {!hideChrome && (
        <StudioTabBar
          paneId={pane.id}
          tabs={pane.tabs}
          activeTabId={pane.activeTabId}
          isMaximized={isMaximized}
          onSelectTab={(tabId) => selectTab(pane.id, tabId)}
          onCloseTab={closePanel}
          onToggleMaximize={toggleMaximizePane ? () => toggleMaximizePane(pane.id) : undefined}
          onStartDragTab={(tabId, e) => startDrag(tabId, pane.id, e)}
        />
      )}

      <div
        className={`${
          pane.activeTabId === 'viewport' ? '' : 'studio-pane-body '
        }flex-1 flex flex-col min-h-0 min-w-0 w-full h-full overflow-hidden relative`}
      >
        {slots[pane.activeTabId]}
      </div>
    </div>
  );
};
