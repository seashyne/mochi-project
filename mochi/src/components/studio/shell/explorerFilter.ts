// Hierarchy-aware search and quick-filter helpers for StudioExplorerPanel.
// Matches object names and types while keeping ancestor folders/models visible when children match.

import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '@/engine/studio/types';
import { STUDIO_SERVICES } from '@/engine/studio/services';

export type ExplorerQuickFilter = 'all' | 'parts' | 'scripts' | 'gameplay' | 'ui' | 'lights';

/** Display name of every service, so a creator can search "ServerScriptService". */
const SERVICE_NAMES = new Map(STUDIO_SERVICES.map((service) => [service.id, service.name]));

const PART_TYPES = new Set([
  'block', 'sphere', 'cylinder', 'ramp', 'corner_wedge', 'truss', 'platform', 'terrain'
]);

const SCRIPT_TYPES = new Set(['script', 'local_script', 'module_script']);

const GAMEPLAY_TYPES = new Set([
  'coin',
  'jump_pad',
  'hazard',
  'spawn',
  'agent',
  'seat',
  'vehicle_seat',
  'tool'
]);

const UI_NET_TYPES = new Set([
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'remote_event', 'remote_function', 'bindable_event', 'model', 'folder'
]);

const LIGHT_FX_TYPES = new Set(['light', 'particle', 'sound', 'highlight']);

export const EXPLORER_QUICK_FILTERS: { id: ExplorerQuickFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'parts', label: 'Parts' },
  { id: 'scripts', label: 'Scripts' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'ui', label: 'UI & Net' },
  { id: 'lights', label: 'Lights & FX' }
];

export function matchesExplorerObject(
  obj: StudioObject,
  query: string,
  filter: ExplorerQuickFilter
): boolean {
  if (filter === 'parts' && !PART_TYPES.has(obj.type)) return false;
  if (filter === 'scripts' && !SCRIPT_TYPES.has(obj.type) && !obj.luaScript?.trim()) return false;
  if (filter === 'gameplay' && !GAMEPLAY_TYPES.has(obj.type)) return false;
  if (filter === 'ui' && !UI_NET_TYPES.has(obj.type)) return false;
  if (filter === 'lights' && !LIGHT_FX_TYPES.has(obj.type)) return false;

  const q = query.trim().toLowerCase();
  if (!q) return true;

  const typeLabel = OBJECT_TYPE_DEFAULTS[obj.type]?.label?.toLowerCase() ?? '';
  if (
    obj.name.toLowerCase().includes(q) ||
    obj.type.toLowerCase().includes(q) ||
    typeLabel.includes(q)
  ) {
    return true;
  }

  // A creator searches for the service they see in the tree ("ServerScriptService"),
  // not for the internal service id.
  if (obj.serviceId) {
    if (obj.serviceId.toLowerCase().includes(q)) return true;
    const serviceName = SERVICE_NAMES.get(obj.serviceId);
    if (serviceName && serviceName.toLowerCase().includes(q)) return true;
  }
  return false;
}

/**
 * Returns the set of object IDs that should remain visible (matches + ancestors),
 * along with the count of directly matching objects.
 */
export function computeExplorerVisibility(
  objects: StudioObject[],
  query: string,
  filter: ExplorerQuickFilter
): { visibleIds: Set<string> | null; matchCount: number } {
  const isFiltering = Boolean(query.trim()) || filter !== 'all';
  if (!isFiltering) return { visibleIds: null, matchCount: objects.length };

  const byId = new Map<string, StudioObject>();
  for (const obj of objects) byId.set(obj.id, obj);

  const visibleIds = new Set<string>();
  let matchCount = 0;

  for (const obj of objects) {
    if (!matchesExplorerObject(obj, query, filter)) continue;
    matchCount += 1;
    let current: StudioObject | undefined = obj;
    while (current && !visibleIds.has(current.id)) {
      visibleIds.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }

  return { visibleIds, matchCount };
}
