// Shared rules for Studio & Runtime script targets: distinguishes true Script/LocalScript/ModuleScript
// instances and user-authored Part scripts from legacy static geometry comment stubs.

import { OBJECT_TYPE_DEFAULTS } from './objectTypeDefaults';
import type { StudioObject, StudioObjectType } from './types';

/** Object types that genuinely carry executable gameplay behavior out of the box. */
export const AUTO_SCRIPTED_TYPES = new Set<StudioObjectType>([
  'script',
  'local_script',
  'module_script',
  'coin',
  'jump_pad',
  'hazard',
  'platform',
  'agent',
  'tool',
  'spawn'
]);

export const SCRIPT_CLASS_TYPES = new Set<StudioObjectType>([
  'script',
  'local_script',
  'module_script'
]);

/**
 * Returns true if `obj` is a non-gameplay primitive/container still holding its untouched
 * factory placeholder comment/print stub (e.g. `print("Block placed")`).
 */
export function isBoilerplatePartStub(obj: Pick<StudioObject, 'type' | 'luaScript'>): boolean {
  if (AUTO_SCRIPTED_TYPES.has(obj.type)) return false;
  const code = obj.luaScript?.trim();
  if (!code) return true;
  if (code === '-- Baseplate: anchored ground for the whole scene') return true;
  const factoryDefault = OBJECT_TYPE_DEFAULTS[obj.type]?.defaultScript?.trim();
  if (factoryDefault && code === factoryDefault) return true;
  // Comment-only snippet with no executable statements
  const nonCommentLines = code
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('--'));
  return nonCommentLines.length === 0;
}

export function isEditableScriptTabObject(
  obj: StudioObject,
  activeScriptTargetId?: string | null
): boolean {
  if (obj.id === activeScriptTargetId) return true;
  if (SCRIPT_CLASS_TYPES.has(obj.type)) return true;
  if (!obj.luaScript?.trim()) return false;
  return !isBoilerplatePartStub(obj);
}

export function scriptBadgeForType(type: StudioObjectType): string {
  if (type === 'script') return 'Server';
  if (type === 'local_script') return 'Local';
  if (type === 'module_script') return 'Module';
  return 'Part';
}
