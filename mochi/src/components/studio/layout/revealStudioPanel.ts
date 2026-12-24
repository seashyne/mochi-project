import { dockToEdge, switchActiveTab } from './layoutMutations';
import { findPaneByPanelId } from './layoutTreeOps';
import type { LayoutNode, StudioPanelId } from './layoutTypes';

export function revealStudioPanel(root: LayoutNode, id: StudioPanelId) {
  const pane = findPaneByPanelId(root, id);
  if (pane) return pane.activeTabId === id ? root : switchActiveTab(root, pane.id, id);
  // Some presets omit a closed dock entirely. Re-open it without resetting the user's splits.
  return dockToEdge(root, id, id === 'toolbox' ? 'left' : id === 'output' ? 'bottom' : 'right');
}
