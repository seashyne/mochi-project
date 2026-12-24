// Root workspace dock container rendering the recursive split tree and dock overlays.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { revealStudioPanel } from './revealStudioPanel';
import { filterTreeByVisibility } from './layoutMutations';
import { findNodeById, isPaneNode } from './layoutTreeOps';
import type { LayoutContextValue, LayoutNode, StudioPanelId, StudioPanelSlots } from './layoutTypes';
import { StudioDockIndicator } from './StudioDockIndicator';
import { StudioLayoutProvider } from './StudioLayoutContext';
import { StudioSplitNode } from './StudioSplitNode';
import { StudioTabPane } from './StudioTabPane';
import { useLayoutDrag } from './useLayoutDrag';
import { useStudioLayout } from './useStudioLayout';

export interface StudioDockContainerProps {
  slots: StudioPanelSlots;
  toolboxTab?: string;
  panels?: Record<string, boolean>;
  initialLayout?: LayoutNode;
  resetSignal?: number;
  layoutOverride?: { version: number; tree: LayoutNode } | null;
  onLayoutChange?: (tree: LayoutNode) => void;
  onClosePanel?: (panelId: StudioPanelId) => void;
  chromelessViewport?: boolean;
  className?: string;
}

export const StudioDockContainer: React.FC<StudioDockContainerProps> = ({
  slots,
  toolboxTab,
  panels,
  initialLayout,
  resetSignal = 0,
  layoutOverride = null,
  onLayoutChange,
  onClosePanel,
  chromelessViewport = false,
  className
}) => {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const paneElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const [maximizedPaneId, setMaximizedPaneId] = useState<string | null>(null);

  const {
    layout,
    setLayout,
    selectTab,
    closePanel,
    resizeSplit,
    resetLayout,
    handleDropTarget
  } = useStudioLayout(initialLayout);

  useEffect(() => {
    if (resetSignal > 0) {
      setMaximizedPaneId(null);
      resetLayout();
    }
  }, [resetSignal, resetLayout]);

  useEffect(() => {
    if (layoutOverride && layoutOverride.version > 0) {
      setMaximizedPaneId(null);
      setLayout(layoutOverride.tree);
    }
  }, [layoutOverride, setLayout]);

  useEffect(() => {
    onLayoutChange?.(layout);
  }, [layout, onLayoutChange]);

  const previous = useRef({ panels, toolboxTab, layoutOverride, resetSignal, chromelessViewport });
  useEffect(() => {
    const prev = previous.current;
    previous.current = { panels, toolboxTab, layoutOverride, resetSignal, chromelessViewport };
    if (!panels || chromelessViewport || prev.chromelessViewport || prev.layoutOverride !== layoutOverride ||
      resetSignal !== prev.resetSignal) return;
    for (const id of ['explorer', 'properties', 'output', 'toolbox'] as const) {
      if (panels[id] && (!prev.panels?.[id] || (id === 'toolbox' && toolboxTab !== prev.toolboxTab))) {
        setMaximizedPaneId(null);
        setLayout(tree => revealStudioPanel(tree, id));
      }
    }
  }, [panels, toolboxTab, layoutOverride, resetSignal, chromelessViewport, setLayout]);

  const handleClosePanel = useCallback(
    (panelId: StudioPanelId) => {
      if (panelId === 'viewport') return;
      if (onClosePanel) {
        onClosePanel(panelId);
      } else {
        closePanel(panelId);
      }
    },
    [onClosePanel, closePanel]
  );

  const toggleMaximizePane = useCallback((paneId: string) => {
    setMaximizedPaneId((prev) => (prev === paneId ? null : paneId));
  }, []);

  const { dragState, startDrag } = useLayoutDrag({
    workspaceRef,
    paneElementsRef,
    onDropTarget: handleDropTarget
  });

  const registerPaneRect = useCallback(
    (paneId: string, element: HTMLElement | null) => {
      if (element) {
        paneElementsRef.current.set(paneId, element);
      } else {
        paneElementsRef.current.delete(paneId);
      }
    },
    []
  );

  const effectiveLayout = useMemo(() => {
    if (!panels) return layout;
    const filtered = filterTreeByVisibility(layout, panels);
    if (!filtered) {
      // Fallback to standalone viewport if everything else is hidden
      return {
        id: 'pane_viewport',
        type: 'pane' as const,
        tabs: ['viewport' as const],
        activeTabId: 'viewport' as const
      };
    }
    return filtered;
  }, [layout, panels]);

  const displayedLayout = useMemo(() => {
    if (!maximizedPaneId) return effectiveLayout;
    const found = findNodeById(effectiveLayout, maximizedPaneId);
    return found && isPaneNode(found) ? found : effectiveLayout;
  }, [effectiveLayout, maximizedPaneId]);

  const contextValue = useMemo<LayoutContextValue>(
    () => ({
      layout: displayedLayout,
      slots,
      dragState,
      activePanels: panels ?? {},
      selectTab,
      closePanel: handleClosePanel,
      resizeSplit,
      startDrag,
      resetLayout,
      registerPaneRect,
      maximizedPaneId,
      toggleMaximizePane,
      chromelessViewport
    }),
    [
      displayedLayout,
      slots,
      dragState,
      panels,
      selectTab,
      handleClosePanel,
      resizeSplit,
      startDrag,
      resetLayout,
      registerPaneRect,
      maximizedPaneId,
      toggleMaximizePane,
      chromelessViewport
    ]
  );

  const renderNode = (node: LayoutNode): React.ReactNode => {
    if (isPaneNode(node)) {
      const pane = findNodeById(effectiveLayout, node.id);
      return pane && isPaneNode(pane) ? <StudioTabPane key={node.id} pane={pane} /> : null;
    }
    return (
      <StudioSplitNode
        key={node.id}
        node={node}
        renderChild={renderNode}
      />
    );
  };

  return (
    <StudioLayoutProvider value={contextValue}>
      <div
        ref={workspaceRef}
        data-testid="studio-dock-container"
        className={`flex-1 flex min-w-0 min-h-0 w-full h-full relative overflow-hidden bg-studio-bg ${
          className ?? ''
        }`}
      >
        {/* Keep the viewport in its original React branch through hide, maximize and restore. */}
        {renderNode(layout)}
        <StudioDockIndicator
          dragState={dragState}
          target={dragState?.target ?? null}
        />
      </div>
    </StudioLayoutProvider>
  );
};
