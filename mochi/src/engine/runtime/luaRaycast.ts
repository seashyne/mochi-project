// `world:Raycast` for scripts.
// Supports both legacy `world:Raycast(origin, dir, ignorePart)` and full
// `RaycastParams.new()` (`FilterType = Enum.RaycastFilterType.Exclude | Include`,
// `FilterDescendantsInstances = { ... }`, respecting `CanQuery`).

import type { RaycastOptions } from '../physics';
import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { readProp, toVec3 } from './types';

export interface RaycastHelpers {
  /** Resolves a value a script passed to the node behind it, if any. */
  resolveNode: (value: unknown) => LiveNode | undefined;
  /** Wraps a node so a script can read `.Name`, `.Position` and the rest. */
  wrapNode: (node: LiveNode) => Record<string, unknown>;
}

export type RaycastResult = Record<string, unknown> | undefined;

function collectNodeAndDescendants(root: LiveNode, out: Set<string>): void {
  if (root.body) out.add(root.body.id);
  for (const child of root.children) collectNodeAndDescendants(child, out);
}

function collectFilterBodyIds(raw: unknown, helpers: RaycastHelpers): Set<string> {
  const ids = new Set<string>();
  if (!raw || typeof raw !== 'object') return ids;

  const direct = helpers.resolveNode(raw);
  if (direct) {
    collectNodeAndDescendants(direct, ids);
    return ids;
  }

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const node = helpers.resolveNode(item);
      if (node) collectNodeAndDescendants(node, ids);
    }
    return ids;
  }

  for (let i = 1; ; i += 1) {
    const item = readProp(raw, String(i));
    if (item === undefined || item === null) break;
    const node = helpers.resolveNode(item);
    if (node) collectNodeAndDescendants(node, ids);
  }
  return ids;
}

function isRaycastParamsTable(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  return (
    readProp(value, '_isRaycastParams') === true ||
    readProp(value, 'FilterDescendantsInstances') !== undefined ||
    readProp(value, 'FilterType') !== undefined
  );
}

export function createRaycast(deps: RuntimeApiDeps, helpers: RaycastHelpers) {
  return (originValue: unknown, directionValue: unknown, paramsOrIgnore?: unknown): RaycastResult => {
    const origin = toVec3(originValue);
    const raw = toVec3(directionValue);
    const reach = Math.hypot(raw.x, raw.y, raw.z);
    if (!Number.isFinite(reach) || reach <= 0) return undefined;

    const options: RaycastOptions = { respectCanQuery: true };

    if (isRaycastParamsTable(paramsOrIgnore)) {
      const filterType = String(readProp(paramsOrIgnore, 'FilterType') ?? 'Exclude').toLowerCase();
      const bodyIds = collectFilterBodyIds(readProp(paramsOrIgnore, 'FilterDescendantsInstances'), helpers);
      if (filterType === 'include' || filterType === 'whitelist') {
        options.includeBodyIds = bodyIds;
      } else if (bodyIds.size > 0) {
        options.excludeBodyIds = bodyIds;
      }
    } else if (paramsOrIgnore) {
      const bodyIds = collectFilterBodyIds(paramsOrIgnore, helpers);
      if (bodyIds.size > 0) options.excludeBodyIds = bodyIds;
    }

    const result = deps.world.raycast(
      origin,
      { x: raw.x / reach, y: raw.y / reach, z: raw.z / reach },
      reach,
      options
    );
    if (!result.hit) return undefined;

    return {
      Instance: result.node ? helpers.wrapNode(result.node) : undefined,
      Position: result.point,
      Normal: result.normal,
      Distance: result.distance,
      Material: result.node?.def.material ?? 'plastic'
    };
  };
}
