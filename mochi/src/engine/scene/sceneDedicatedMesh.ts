// Workspace visibility and instancing eligibility rules shared by published world loading.
// Keeps dynamic physics bodies, hierarchies, constrained parts, scripts, and non-workspace
// service templates out of static InstancedMesh batches so Studio and Player stay 1:1.

import type { StudioObject } from '../studio/types';

/** True when an object lives in the active 3D Workspace (not ReplicatedStorage / ServerStorage / StarterPack). */
export function isInWorkspace(obj: Pick<StudioObject, 'serviceId'>): boolean {
  return (obj.serviceId ?? 'workspace') === 'workspace';
}

/**
 * Returns object IDs that require a dedicated Three.js Object3D instead of being
 * baked into a static InstancedMesh batch.
 */
export function buildDedicatedMeshIds(objects: StudioObject[]): Set<string> {
  const dedicated = new Set<string>();
  for (const obj of objects) {
    if (
      obj.luaScript?.trim() ||
      obj.csgMesh ||
      obj.visible === false ||
      obj.anchored === false ||
      !isInWorkspace(obj) ||
      Boolean(obj.parentId)
    ) {
      dedicated.add(obj.id);
    }
    if (obj.parentId) {
      dedicated.add(obj.parentId);
    }
    if (obj.constraint?.attachment0) dedicated.add(obj.constraint.attachment0);
    if (obj.constraint?.attachment1) dedicated.add(obj.constraint.attachment1);
  }
  return dedicated;
}
