// Built-in Studio workspace layout presets and user-saved custom layout persistence.
// Allows 1-click switching between workflow layouts plus saving/exporting custom splits.

import { cloneTree, getAllPanels } from './layoutTreeOps';
import { createDefaultLayout } from './layoutDefaults';
import type { LayoutNode } from './layoutTypes';
import type { StudioPanelName } from '../shell/ribbonTypes';

export type WorkspacePresetId =
  | 'balanced'
  | 'wide_viewport'
  | 'map_builder'
  | 'scripting'
  | 'left_handed'
  | 'zen_viewport';

export interface WorkspaceLayoutPreset {
  id: WorkspacePresetId;
  name: string;
  subtitle: string;
  panels: Record<StudioPanelName, boolean>;
  createTree: () => LayoutNode;
}

export interface CustomSavedLayout {
  id: string;
  name: string;
  savedAt: string;
  panels: Record<StudioPanelName, boolean>;
  tree: LayoutNode;
}

export const STORAGE_KEY_CUSTOM_LAYOUTS = 'mochi_studio_custom_layouts_v1';

export const WORKSPACE_PRESETS: WorkspaceLayoutPreset[] = [
  {
    id: 'balanced',
    name: 'Balanced Studio',
    subtitle: 'Toolbox left, wide 3D center, Explorer + Properties right',
    panels: { toolbox: true, explorer: true, properties: true, output: true },
    createTree: () => createDefaultLayout()
  },
  {
    id: 'wide_viewport',
    name: 'Wide 3D Viewport',
    subtitle: '74% 3D canvas with tabbed right-side tools',
    panels: { toolbox: true, explorer: true, properties: true, output: true },
    createTree: () => ({
      id: 'split_wide_root',
      type: 'split',
      direction: 'horizontal',
      splitRatio: 0.74,
      first: {
        id: 'split_wide_left',
        type: 'split',
        direction: 'vertical',
        splitRatio: 0.84,
        first: { id: 'pane_viewport', type: 'pane', tabs: ['viewport'], activeTabId: 'viewport' },
        second: { id: 'pane_output', type: 'pane', tabs: ['output'], activeTabId: 'output' }
      },
      second: {
        id: 'split_wide_right',
        type: 'split',
        direction: 'vertical',
        splitRatio: 0.48,
        first: { id: 'pane_tools_tabs', type: 'pane', tabs: ['toolbox', 'explorer'], activeTabId: 'toolbox' },
        second: { id: 'pane_properties', type: 'pane', tabs: ['properties'], activeTabId: 'properties' }
      }
    })
  },
  {
    id: 'map_builder',
    name: 'Map & Terrain',
    subtitle: 'Full-height 3D scene with wide Map Kit dock',
    panels: { toolbox: true, explorer: true, properties: true, output: false },
    createTree: () => ({
      id: 'split_map_root',
      type: 'split',
      direction: 'horizontal',
      splitRatio: 0.25,
      first: { id: 'pane_toolbox', type: 'pane', tabs: ['toolbox'], activeTabId: 'toolbox' },
      second: {
        id: 'split_map_right',
        type: 'split',
        direction: 'horizontal',
        splitRatio: 0.74,
        first: { id: 'pane_viewport', type: 'pane', tabs: ['viewport'], activeTabId: 'viewport' },
        second: { id: 'pane_inspector_tabs', type: 'pane', tabs: ['properties', 'explorer'], activeTabId: 'properties' }
      }
    })
  },
  {
    id: 'scripting',
    name: 'Scripting & Log',
    subtitle: 'Large Output console & Explorer for Lua workflows',
    panels: { toolbox: false, explorer: true, properties: true, output: true },
    createTree: () => ({
      id: 'split_script_root',
      type: 'split',
      direction: 'horizontal',
      splitRatio: 0.2,
      first: { id: 'pane_explorer', type: 'pane', tabs: ['explorer'], activeTabId: 'explorer' },
      second: {
        id: 'split_script_main',
        type: 'split',
        direction: 'horizontal',
        splitRatio: 0.74,
        first: {
          id: 'split_script_center',
          type: 'split',
          direction: 'vertical',
          splitRatio: 0.62,
          first: { id: 'pane_viewport', type: 'pane', tabs: ['viewport'], activeTabId: 'viewport' },
          second: { id: 'pane_output', type: 'pane', tabs: ['output'], activeTabId: 'output' }
        },
        second: { id: 'pane_properties', type: 'pane', tabs: ['properties'], activeTabId: 'properties' }
      }
    })
  },
  {
    id: 'left_handed',
    name: 'Left Inspector',
    subtitle: 'Explorer & Properties on left, Toolbox on right',
    panels: { toolbox: true, explorer: true, properties: true, output: true },
    createTree: () => ({
      id: 'split_left_root',
      type: 'split',
      direction: 'horizontal',
      splitRatio: 0.24,
      first: {
        id: 'split_left_inspector',
        type: 'split',
        direction: 'vertical',
        splitRatio: 0.42,
        first: { id: 'pane_explorer', type: 'pane', tabs: ['explorer'], activeTabId: 'explorer' },
        second: { id: 'pane_properties', type: 'pane', tabs: ['properties'], activeTabId: 'properties' }
      },
      second: {
        id: 'split_left_main',
        type: 'split',
        direction: 'horizontal',
        splitRatio: 0.73,
        first: {
          id: 'split_left_vp',
          type: 'split',
          direction: 'vertical',
          splitRatio: 0.8,
          first: { id: 'pane_viewport', type: 'pane', tabs: ['viewport'], activeTabId: 'viewport' },
          second: { id: 'pane_output', type: 'pane', tabs: ['output'], activeTabId: 'output' }
        },
        second: { id: 'pane_toolbox', type: 'pane', tabs: ['toolbox'], activeTabId: 'toolbox' }
      }
    })
  },
  {
    id: 'zen_viewport',
    name: 'Zen Fullscreen',
    subtitle: '100% 3D viewport without dock distractions',
    panels: { toolbox: false, explorer: false, properties: false, output: false },
    createTree: () => createDefaultLayout()
  }
];

export function isValidLayoutTree(tree: unknown): tree is LayoutNode {
  if (!tree || typeof tree !== 'object') return false;
  try {
    return getAllPanels(tree as LayoutNode).includes('viewport');
  } catch {
    return false;
  }
}

export function loadCustomLayouts(): CustomSavedLayout[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CUSTOM_LAYOUTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomSavedLayout[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => Boolean(item?.id && item?.name && isValidLayoutTree(item.tree)));
  } catch {
    return [];
  }
}

function persistCustomLayouts(list: CustomSavedLayout[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY_CUSTOM_LAYOUTS, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export function saveCustomLayout(
  name: string,
  tree: LayoutNode,
  panels: Record<StudioPanelName, boolean>
): CustomSavedLayout[] {
  const trimmed = name.trim();
  if (!trimmed || !isValidLayoutTree(tree)) return loadCustomLayouts();
  const entry: CustomSavedLayout = {
    id: `layout_${Date.now().toString(36)}`,
    name: trimmed.slice(0, 40),
    savedAt: new Date().toISOString(),
    panels: { ...panels },
    tree: cloneTree(tree)
  };
  const next = [entry, ...loadCustomLayouts()].slice(0, 12);
  persistCustomLayouts(next);
  return next;
}

export function deleteCustomLayout(id: string): CustomSavedLayout[] {
  const next = loadCustomLayouts().filter((item) => item.id !== id);
  persistCustomLayouts(next);
  return next;
}
