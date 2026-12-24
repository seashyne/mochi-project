import type { StudioObject } from '../types';

/** The toolbox, brush cursor and ray pick must all address the same editable layer. */
export function isEditableTerrain(object: StudioObject) {
  return object.type === 'terrain' && object.visible !== false && !object.locked &&
    (object.serviceId ?? 'workspace') === 'workspace';
}

export function terrainTarget(objects: StudioObject[], selectedId: string | null) {
  return objects.find(o => o.id === selectedId && isEditableTerrain(o)) ?? objects.find(isEditableTerrain);
}
