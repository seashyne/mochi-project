// Pure spatial & projection helpers for WorldUiRuntime (anchor resolution,
// viewport projection, line-of-sight raycast, highlight mesh collection).

import * as THREE from 'three';
import type { ProjectedWorldUiItem } from '../gui/worldUiStore';
import type { PhysicsWorld } from '../physics';
import type { LiveNode } from './liveNode';
import type { RuntimeWorld } from './objectRegistry';
import type { RuntimeVec3 } from './types';

const NON_GEOMETRY_TYPES = new Set([
  'folder', 'tool', 'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight', 'constraint', 'particle'
]);

export function resolveAnchorPosition(world: RuntimeWorld, host: LiveNode): THREE.Vector3 {
  if (host.type === 'model' || host.type === 'tool') {
    if (host.primaryPartId) {
      const primary = world.get(host.primaryPartId);
      if (primary) return new THREE.Vector3(primary.position.x, primary.position.y, primary.position.z);
    }
    const solids = host.children.filter((child) => !NON_GEOMETRY_TYPES.has(child.type));
    if (solids.length > 0) {
      const sum = new THREE.Vector3();
      for (const child of solids) sum.add(new THREE.Vector3(child.position.x, child.position.y, child.position.z));
      return sum.divideScalar(solids.length);
    }
  }
  return new THREE.Vector3(host.position.x, host.position.y, host.position.z);
}

export function collectHighlightTargets(host: LiveNode): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const visit = (current: LiveNode) => {
    if (!NON_GEOMETRY_TYPES.has(current.type)) out.push(current.mesh);
    for (const child of current.children) visit(child);
  };
  visit(host);
  return out;
}

export function projectToViewport(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number
): { x: number; y: number } | null {
  const projected = worldPos.clone().project(camera);
  if (projected.z < -1 || projected.z > 1) return null;
  if (Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25) return null;
  return {
    x: Math.round((projected.x * 0.5 + 0.5) * width * 2) / 2,
    y: Math.round((-projected.y * 0.5 + 0.5) * height * 2) / 2
  };
}

function collectDescendantBodyIds(node: LiveNode, out: Set<string>): void {
  if (node.body) out.add(node.body.id);
  for (const child of node.children) collectDescendantBodyIds(child, out);
}

export function checkPromptLineOfSight(
  physics: PhysicsWorld,
  playerPosition: RuntimeVec3,
  target: THREE.Vector3,
  host: LiveNode,
  playerBodyId?: string
): boolean {
  const origin = { x: playerPosition.x, y: playerPosition.y + 1.2, z: playerPosition.z };
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.15) return true;
  const excludeBodyIds = new Set<string>();
  if (playerBodyId) excludeBodyIds.add(playerBodyId);
  collectDescendantBodyIds(host, excludeBodyIds);
  const hit = physics.raycast(
    origin,
    { x: dx / dist, y: dy / dist, z: dz / dist },
    Math.max(0.01, dist - 0.15),
    { excludeBodyIds, respectCanQuery: true }
  );
  return !hit.hit;
}

export function buildProjectedSignature(items: ProjectedWorldUiItem[]): string {
  if (items.length === 0) return '';
  return items
    .map((item) =>
      item.kind === 'proximity_prompt'
        ? `p:${item.id}:${item.screenX}:${item.screenY}:${item.actionText}:${item.objectText}:${item.keyLabel}:${item.holdProgress.toFixed(2)}`
        : `b:${item.id}:${item.screenX}:${item.screenY}:${item.width}x${item.height}:${item.opacity.toFixed(2)}:${item.guiRootId ?? ''}:${item.fallbackText ?? ''}`
    )
    .join('|');
}

export function advancePromptHold(
  state: { holding: boolean; holdElapsed: number },
  holdDuration: number,
  dt: number
): boolean {
  if (!state.holding) return false;
  if (holdDuration <= 0) {
    state.holding = false;
    state.holdElapsed = 0;
    return true;
  }
  state.holdElapsed += Math.max(0, dt);
  if (state.holdElapsed >= holdDuration) {
    state.holding = false;
    state.holdElapsed = 0;
    return true;
  }
  return false;
}
