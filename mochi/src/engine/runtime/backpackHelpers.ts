// Pure helpers & snapshot types for BackpackRuntime.

import type { LiveNode } from './liveNode';
import type { RuntimeVec3 } from './types';

export interface BackpackToolSnapshot {
  id: string;
  name: string;
  toolTip: string;
  equipped: boolean;
  slot: number;
  enabled: boolean;
  canBeDropped: boolean;
}

export interface ToolSignalBuckets {
  equipped: Set<() => void>;
  unequipped: Set<() => void>;
  activated: Set<() => void>;
  deactivated: Set<() => void>;
  changed: Set<(prop: string) => void>;
}

const savedBodyFlags = new WeakMap<LiveNode, { isTrigger: boolean; canQuery: boolean }>();

export function setToolWorldHidden(toolNode: LiveNode, hidden: boolean): void {
  const apply = (node: LiveNode) => {
    node.setVisible(!hidden);
    if (node.body) {
      if (hidden) {
        if (!savedBodyFlags.has(node)) {
          savedBodyFlags.set(node, { isTrigger: node.body.isTrigger, canQuery: node.body.canQuery });
        }
        node.body.isTrigger = true;
        node.body.canQuery = false;
      } else {
        const saved = savedBodyFlags.get(node);
        node.body.isTrigger = saved?.isTrigger ?? false;
        node.body.canQuery = saved?.canQuery ?? true;
      }
    }
    for (const child of node.children) apply(child);
  };
  apply(toolNode);
}

/** Resolves the owning Tool node if a touched collider belongs to a Tool or its Handle child. */
export function findToolOwner(node: LiveNode | undefined): LiveNode | null {
  let cursor = node ?? null;
  while (cursor) {
    if (cursor.def.type === 'tool') return cursor;
    cursor = cursor.parent;
  }
  return null;
}

export function moveToolTreeTo(toolNode: LiveNode, worldTarget: RuntimeVec3): void {
  const dx = worldTarget.x - toolNode.position.x;
  const dy = worldTarget.y - toolNode.position.y;
  const dz = worldTarget.z - toolNode.position.z;
  const shift = (n: LiveNode) => {
    n.setPosition(n.position.x + dx, n.position.y + dy, n.position.z + dz);
    for (const child of n.children) shift(child);
  };
  shift(toolNode);
}
