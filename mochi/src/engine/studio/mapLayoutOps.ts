// Grouped multi-part layout operations for Map Designer: cohesive ground-drop,
// +90 degree pivot rotation, and XZ grid snapping across Models and descendants.

import { computeGroundDropY } from './mapPlacement';
import type { StudioObject } from './types';

export interface MapLayoutPatch {
  id: string;
  updates: Partial<StudioObject>;
}

function collectTopSelected(objects: StudioObject[], selectedIds: string[]): StudioObject[] {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const selectedSet = new Set(selectedIds);
  const hasSelectedAncestor = (obj: StudioObject): boolean => {
    let parentId = obj.parentId;
    while (parentId) {
      if (selectedSet.has(parentId)) return true;
      parentId = byId.get(parentId)?.parentId;
    }
    return false;
  };
  return objects.filter((o) => selectedSet.has(o.id) && !hasSelectedAncestor(o));
}

function collectDescendants(objects: StudioObject[], rootId: string): StudioObject[] {
  const childrenByParent = new Map<string, StudioObject[]>();
  for (const obj of objects) {
    if (!obj.parentId) continue;
    const list = childrenByParent.get(obj.parentId) ?? [];
    list.push(obj);
    childrenByParent.set(obj.parentId, list);
  }
  const out: StudioObject[] = [];
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    out.push(cur);
    const next = childrenByParent.get(cur.id);
    if (next) stack.push(...next);
  }
  return out;
}

/** Computes ground-drop patches for selected objects, carrying Model descendants together. */
export function computeDropGroundUpdates(objects: StudioObject[], selectedIds: string[]): MapLayoutPatch[] {
  const out: MapLayoutPatch[] = [];
  for (const obj of collectTopSelected(objects, selectedIds)) {
    if (obj.type === 'terrain') continue;
    const nextY = computeGroundDropY(obj, objects);
    const dy = nextY - obj.position.y;
    out.push({ id: obj.id, updates: { position: { ...obj.position, y: nextY } } });
    if (obj.type === 'model' && Math.abs(dy) > 0.001) {
      for (const child of collectDescendants(objects, obj.id)) {
        out.push({
          id: child.id,
          updates: { position: { ...child.position, y: Number((child.position.y + dy).toFixed(2)) } }
        });
      }
    }
  }
  return out;
}

/** Rotates selected objects +90 deg around Y; orbits Model descendants cohesively around pivot. */
export function computeRotateSelection90Updates(objects: StudioObject[], selectedIds: string[]): MapLayoutPatch[] {
  const step = Math.PI / 2;
  const out: MapLayoutPatch[] = [];
  for (const obj of collectTopSelected(objects, selectedIds)) {
    out.push({ id: obj.id, updates: { rotation: { ...obj.rotation, y: Number((obj.rotation.y + step).toFixed(4)) } } });
    if (obj.type !== 'model') continue;
    for (const child of collectDescendants(objects, obj.id)) {
      const dx = child.position.x - obj.position.x;
      const dz = child.position.z - obj.position.z;
      out.push({
        id: child.id,
        updates: {
          position: { x: Number((obj.position.x + dz).toFixed(3)), y: child.position.y, z: Number((obj.position.z - dx).toFixed(3)) },
          rotation: { ...child.rotation, y: Number((child.rotation.y + step).toFixed(4)) }
        }
      });
    }
  }
  return out;
}

/** Snaps selected objects to XZ grid, shifting Model descendants by the same delta. */
export function computeSnapSelectionGridUpdates(
  objects: StudioObject[],
  selectedIds: string[],
  gridSize: number
): MapLayoutPatch[] {
  if (gridSize <= 0) return [];
  const snap = (n: number) => Number((Math.round(n / gridSize) * gridSize).toFixed(2));
  const out: MapLayoutPatch[] = [];
  for (const obj of collectTopSelected(objects, selectedIds)) {
    const nx = snap(obj.position.x);
    const nz = snap(obj.position.z);
    const dx = nx - obj.position.x;
    const dz = nz - obj.position.z;
    out.push({ id: obj.id, updates: { position: { x: nx, y: obj.position.y, z: nz } } });
    if (obj.type !== 'model' || (Math.abs(dx) < 0.0001 && Math.abs(dz) < 0.0001)) continue;
    for (const child of collectDescendants(objects, obj.id)) {
      out.push({
        id: child.id,
        updates: { position: { x: Number((child.position.x + dx).toFixed(2)), y: child.position.y, z: Number((child.position.z + dz).toFixed(2)) } }
      });
    }
  }
  return out;
}
