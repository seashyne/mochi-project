// Searchable catalog builder and ranking filter for Studio Command Palette (Ctrl+K)
// and Quick Insert popup (Ctrl+I): scene objects, insertable parts, commands, and tool views.

import { OBJECT_TYPE_DEFAULTS, type StudioObject, type StudioObjectType } from '@/engine/studio/types';
import { PART_MENU } from './ribbonCatalog';
import type { StudioPanelName, StudioRibbonActions, StudioRibbonTab } from './ribbonTypes';
import type { StudioToolboxTab } from './StudioToolboxPanel';

export type PaletteCategory = 'all' | 'object' | 'insert' | 'command' | 'tool';

export interface PaletteEntry {
  id: string;
  category: Exclude<PaletteCategory, 'all'>;
  label: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  badge?: string;
  onExecute: () => void;
}

export interface PaletteCatalogDeps {
  objects: StudioObject[];
  panels: Record<StudioPanelName, boolean>;
  ribbonActions: StudioRibbonActions;
  onSelectObject?: (id: string) => void;
  onFocusObject?: (id: string) => void;
  onSelectToolboxTab?: (tab: StudioToolboxTab) => void;
  onRibbonTab: (tab: StudioRibbonTab) => void;
  onOpenCustomizer?: () => void;
  onOpenProjectManager?: () => void;
  onResetLayout?: () => void;
}

const TOOL_ITEMS: [StudioToolboxTab, string, string, string][] = [
  ['map', 'Templates & Map Designer', 'Open map blueprints, templates & minimap', 'template map kit layout blueprint'],
  ['insert', 'Elements & Insert Parts', 'Open draggable 3D primitives & gameplay palette', 'element part spawn add object'],
  ['models', '3D Models Library', 'Search and drag 3D models & prefabs onto scene', 'model 3d prefab house tree car drag'],
  ['terrain', 'Terrain Sculpt', 'Open voxel terrain brushes & biomes', 'voxel ground water biome'],
  ['materials', 'Materials', 'Open material & texture library', 'texture surface pbr color'],
  ['assets', 'My Assets', 'Browse uploaded models & textures', 'library files mesh'],
  ['community', 'Community Toolbox', 'Browse shared prefabs & kits', 'prefab marketplace public'],
  ['scripts', 'Server Scripts', 'Manage server scripts & remote events', 'lua luau remote event'],
  ['import', 'Import Model', 'Import GLB / GLTF 3D model', 'upload glb gltf fbx mesh']
];

const MODE_ITEMS: [StudioRibbonTab, string, string, string][] = [
  ['home', '3D Viewport (Home)', 'Return to main 3D scene editor', 'scene builder viewport'],
  ['script', 'Luau Script Editor', 'Switch to full script editor', 'code lua ide console'],
  ['animation', 'Animation Editor', 'Open timeline & keyframe rig editor', 'rig timeline clip keyframe'],
  ['ui', 'UI Editor', 'Design in-game HUD & ScreenGui', 'hud screengui interface'],
  ['analytics', 'Analytics', 'Inspect game telemetry & stats', 'metrics stats telemetry'],
  ['publish', 'Publish Release', 'Publish game build to portal', 'release deploy upload']
];

function cmd(
  id: string,
  label: string,
  subtitle: string,
  keywords: string,
  onExecute: () => void,
  shortcut?: string
): PaletteEntry {
  return { id: `cmd:${id}`, category: 'command', label, subtitle, keywords, shortcut, onExecute };
}

export function buildPaletteEntries(deps: PaletteCatalogDeps): PaletteEntry[] {
  const {
    objects, panels, ribbonActions: a,
    onSelectObject, onFocusObject, onSelectToolboxTab, onRibbonTab,
    onOpenCustomizer, onOpenProjectManager, onResetLayout
  } = deps;

  const entries: PaletteEntry[] = [];

  for (const part of PART_MENU) {
    const meta = OBJECT_TYPE_DEFAULTS[part.type as StudioObjectType];
    entries.push({
      id: `insert:${part.type}`,
      category: 'insert',
      label: meta?.label ?? part.label,
      subtitle: `Insert ${part.label} into Workspace`,
      keywords: `insert add new create ${part.type} ${part.label} ${meta?.label ?? ''}`,
      badge: 'Insert',
      onExecute: () => a.onAddObject(part.type)
    });
  }
  for (const extraType of ['corner_wedge', 'truss'] as StudioObjectType[]) {
    const meta = OBJECT_TYPE_DEFAULTS[extraType];
    entries.push({
      id: `insert:${extraType}`,
      category: 'insert',
      label: meta.label,
      subtitle: `Insert ${meta.label} into Workspace`,
      keywords: `insert add new create ${extraType} ${meta.label} part shape`,
      badge: 'Insert',
      onExecute: () => a.onAddObject(extraType)
    });
  }

  for (const obj of objects) {
    const meta = OBJECT_TYPE_DEFAULTS[obj.type];
    entries.push({
      id: `object:${obj.id}`,
      category: 'object',
      label: obj.name,
      subtitle: `${meta?.label ?? obj.type}${obj.luaScript ? ' - Scripted' : ''}`,
      keywords: `${obj.name} ${obj.type} ${meta?.label ?? ''} ${obj.serviceId ?? 'workspace'} ${obj.luaScript ? 'script lua' : ''}`,
      badge: obj.type,
      onExecute: () => {
        onSelectObject?.(obj.id);
        onFocusObject?.(obj.id);
      }
    });
  }

  entries.push(
    cmd('playtest', 'Playtest Scene', 'Launch interactive playtest in viewport', 'play test run start game', a.onPlaytest, 'F5'),
    cmd('save', 'Save Project', 'Save current scene draft', 'save draft persist', a.onSave, 'Ctrl+S'),
    cmd('snap', a.snapping ? 'Disable Grid Snapping' : 'Enable Grid Snapping', 'Toggle transform grid snapping', 'snap grid align', a.onToggleSnap),
    cmd('gizmo-move', 'Move Tool (Translate)', 'Switch 3D gizmo to translate mode', 'move translate position gizmo', () => a.onGizmoMode('translate'), 'W'),
    cmd('gizmo-rotate', 'Rotate Tool', 'Switch 3D gizmo to rotate mode', 'rotate turn angle gizmo', () => a.onGizmoMode('rotate'), 'E'),
    cmd('gizmo-scale', 'Scale Tool', 'Switch 3D gizmo to scale mode', 'scale resize size gizmo', () => a.onGizmoMode('scale'), 'R'),
    cmd('run-script', 'Run Lua Script', 'Execute active scene script', 'lua run script execute', a.onRunScript),
    cmd('toggle-explorer', `${panels.explorer ? 'Hide' : 'Show'} Explorer`, 'Toggle Explorer hierarchy panel', 'view panel dock explorer hierarchy', () => a.onTogglePanel('explorer')),
    cmd('toggle-properties', `${panels.properties ? 'Hide' : 'Show'} Properties`, 'Toggle Properties inspector panel', 'view panel dock properties inspector', () => a.onTogglePanel('properties')),
    cmd('toggle-output', `${panels.output ? 'Hide' : 'Show'} Output Console`, 'Toggle Output log dock', 'view panel dock output console logs', () => a.onTogglePanel('output')),
    cmd('toggle-toolbox', `${panels.toolbox ? 'Hide' : 'Show'} Toolbox Drawer`, 'Toggle left Toolbox dock', 'view panel dock toolbox', () => a.onTogglePanel('toolbox'))
  );

  if (a.canUndo) entries.push(cmd('undo', 'Undo', 'Revert last scene change', 'undo revert history', a.onUndo, 'Ctrl+Z'));
  if (a.canRedo) entries.push(cmd('redo', 'Redo', 'Re-apply undone change', 'redo history', a.onRedo, 'Ctrl+Y'));
  if (a.hasSelection) {
    entries.push(
      cmd('duplicate', 'Duplicate Selection', 'Clone selected parts', 'duplicate clone copy', a.onDuplicate, 'Ctrl+D'),
      cmd('anchor', a.isAnchored ? 'Unanchor Selection' : 'Anchor Selection', 'Toggle physics anchor on selection', 'anchor physics lock freeze', a.onToggleAnchor, 'Alt+A'),
      cmd('group', 'Group into Model', 'Group selected objects', 'group model container', a.onGroup, 'Ctrl+G'),
      cmd('delete', 'Delete Selection', 'Remove selected objects', 'delete remove trash', a.onDelete, 'Del')
    );
  }
  if (a.onBakeLightmap) {
    entries.push(cmd('bake-light', 'Bake Lightmap (UV2)', 'Compute hemisphere AO and sun shadows', 'bake lightmap lighting shadows gi', a.onBakeLightmap));
  }
  if (a.partOps) {
    const p = a.partOps;
    entries.push(
      cmd('space-toggle', `Switch Gizmo Space (${p.gizmoSpace === 'world' ? 'Local' : 'World'})`, 'Toggle Local vs World transform axes', 'local world space axis gizmo', p.onToggleGizmoSpace, 'Ctrl+L'),
      cmd('collisions-toggle', `Collisions: ${p.collisionsEnabled ? 'Turn OFF' : 'Turn ON'}`, 'Toggle collision-aware surface dragging', 'collision collide overlap snap', p.onToggleCollisions),
      cmd('join-surfaces', `Join Surfaces (Auto-Weld): ${p.joinSurfaces ? 'Turn OFF' : 'Turn ON'}`, 'Automatically weld touching parts on drop', 'join surfaces auto weld constraint', p.onToggleJoinSurfaces),
      cmd('unlock-all', 'Unlock All Locked Parts', 'Clear Locked flag across all parts in scene', 'unlock all locked part', p.onUnlockAll)
    );
    if (a.hasSelection) {
      entries.push(cmd('lock-toggle', p.isLocked ? 'Unlock Selection' : 'Lock Selection', 'Toggle viewport click/drag lock on selected parts', 'lock unlock protect part', p.onToggleLock));
    }
    if (p.canMultiPart) {
      entries.push(
        cmd('csg-union', 'CSG Union Selected Parts', 'Merge selected parts into one 3D solid', 'csg union merge combine boolean solid', p.onCsgUnion),
        cmd('csg-subtract', 'CSG Subtract (Carve) Parts', 'Carve 2nd+ selected parts out of the 1st part', 'csg subtract negate carve hole boolean', p.onCsgSubtract),
        cmd('weld-selected', 'Weld Selected Parts', 'Create rigid weld constraints between selected parts', 'weld join constraint rigid', p.onWeldSelected),
        cmd('align-floor', 'Align Bottoms (Y Min)', 'Align bottom faces of selected parts', 'align bottom floor y min', () => p.onAlign('y', 'min')),
        cmd('align-center-x', 'Align Center X', 'Center-align selected parts along X', 'align center x', () => p.onAlign('x', 'center')),
        cmd('align-center-z', 'Align Center Z', 'Center-align selected parts along Z', 'align center z', () => p.onAlign('z', 'center'))
      );
    }
    if (p.canDistribute) {
      entries.push(
        cmd('dist-x', 'Distribute Evenly on X', 'Space 3+ selected parts evenly along X', 'distribute space even x', () => p.onDistribute('x')),
        cmd('dist-z', 'Distribute Evenly on Z', 'Space 3+ selected parts evenly along Z', 'distribute space even z', () => p.onDistribute('z'))
      );
    }
    if (p.canSeparate) {
      entries.push(cmd('csg-separate', 'Separate CSG Solid', 'Restore original editable parts from CSG solid', 'csg separate ununion split restore', p.onCsgSeparate));
    }
  }
  if (onOpenProjectManager) {
    entries.push(cmd('projects', 'Project Manager & Snapshots', 'Manage checkpoints, versions & files', 'project snapshot backup version', onOpenProjectManager));
  }
  if (onOpenCustomizer) {
    entries.push(cmd('customizer', 'Customize Workspace & Theme', 'Change presets, density, accent & ribbon mode', 'theme preset layout customize ui tokens', onOpenCustomizer));
  }
  if (onResetLayout) {
    entries.push(cmd('reset-layout', 'Reset Workspace Layout', 'Restore default panel layout', 'reset layout restore default', onResetLayout));
  }

  if (onSelectToolboxTab) {
    for (const [id, label, subtitle, keywords] of TOOL_ITEMS) {
      entries.push({
        id: `tool:${id}`,
        category: 'tool',
        label,
        subtitle,
        keywords: `tool panel ${label} ${keywords}`,
        badge: 'Tool',
        onExecute: () => onSelectToolboxTab(id)
      });
    }
  }

  for (const [id, label, subtitle, keywords] of MODE_ITEMS) {
    entries.push({
      id: `mode:${id}`,
      category: 'tool',
      label,
      subtitle,
      keywords: `view mode tab ${label} ${keywords}`,
      badge: 'View',
      onExecute: () => onRibbonTab(id)
    });
  }

  return entries;
}

export function filterPaletteEntries(
  entries: PaletteEntry[],
  query: string,
  category: PaletteCategory
): PaletteEntry[] {
  const scoped = category === 'all' ? entries : entries.filter((item) => item.category === category);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return scoped.slice(0, 40);

  const scored: { entry: PaletteEntry; score: number }[] = [];
  for (const entry of scoped) {
    const labelLower = entry.label.toLowerCase();
    const haystack = `${labelLower} ${entry.subtitle.toLowerCase()} ${entry.keywords.toLowerCase()}`;
    if (!terms.every((term) => haystack.includes(term))) continue;

    let score = 10;
    if (labelLower === terms.join(' ')) score += 100;
    else if (labelLower.startsWith(terms[0])) score += 50;
    else if (labelLower.includes(terms[0])) score += 25;
    if (entry.category === 'object') score += 5;
    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label));
  return scored.slice(0, 40).map((s) => s.entry);
}
