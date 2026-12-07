// Pure hierarchy & grouping helpers for useStudioDocument (keeps document hook <= 300 lines).

import type { StudioObject } from '../../engine/studio/types';

/** Expands a selection to include every descendant of any selected group. */
export function collectWithDescendants(objects: StudioObject[], ids: string[]): Set<string> {
  const doomed = new Set<string>(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const obj of objects) {
      if (obj.parentId && doomed.has(obj.parentId) && !doomed.has(obj.id)) {
        doomed.add(obj.id);
        grew = true;
      }
    }
  }
  return doomed;
}

/** Builds a new Model container positioned at the centroid of its grouped members. */
export function buildGroupedModel(
  allObjects: StudioObject[],
  members: StudioObject[],
  modelId: string
): StudioObject {
  const cx = members.reduce((s, o) => s + o.position.x, 0) / members.length;
  const cy = members.reduce((s, o) => s + o.position.y, 0) / members.length;
  const cz = members.reduce((s, o) => s + o.position.z, 0) / members.length;
  const serviceId = members[0]?.serviceId ?? 'workspace';
  const firstParent = members[0]?.parentId ?? null;
  const sharedParent = members.every((m) => (m.parentId ?? null) === firstParent) ? firstParent : null;
  return {
    id: modelId,
    name: `Model_${allObjects.filter((o) => o.type === 'model').length + 1}`,
    type: 'model',
    parentId: sharedParent,
    serviceId,
    position: { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)), z: Number(cz.toFixed(2)) },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#94a3b8'
  };
}
