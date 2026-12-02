// Join Surfaces (Auto-Weld) & Weld Selected helpers for Studio Parts.
// Automatically creates rigid weld constraints between touching parts without duplicating existing welds.

import type { StudioObject } from './types';

const WELDABLE_EXCLUDED = new Set([
  'terrain', 'constraint', 'particle', 'sound', 'light', 'folder', 'model',
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight',
  'module_script', 'remote_event', 'remote_function', 'bindable_event'
]);

function isWeldablePart(obj: StudioObject): boolean {
  if ((obj.serviceId ?? 'workspace') !== 'workspace') return false;
  if (obj.id === 'baseplate_grid_platform' || obj.name === 'Baseplate') return false;
  return !WELDABLE_EXCLUDED.has(obj.type);
}

export function arePartsTouching(a: StudioObject, b: StudioObject, tolerance = 0.08): boolean {
  const ax = Math.abs(a.scale.x) * 0.5;
  const ay = Math.abs(a.scale.y) * 0.5;
  const az = Math.abs(a.scale.z) * 0.5;
  const bx = Math.abs(b.scale.x) * 0.5;
  const by = Math.abs(b.scale.y) * 0.5;
  const bz = Math.abs(b.scale.z) * 0.5;

  const overlapX = (ax + bx + tolerance) - Math.abs(a.position.x - b.position.x);
  const overlapY = (ay + by + tolerance) - Math.abs(a.position.y - b.position.y);
  const overlapZ = (az + bz + tolerance) - Math.abs(a.position.z - b.position.z);

  return overlapX >= 0 && overlapY >= 0 && overlapZ >= 0;
}

function existingWeldPairKeys(objects: StudioObject[]): Set<string> {
  const keys = new Set<string>();
  for (const obj of objects) {
    if (obj.type !== 'constraint' || !obj.constraint) continue;
    const { attachment0, attachment1 } = obj.constraint;
    if (!attachment0 || !attachment1) continue;
    const pair = attachment0 < attachment1 ? `${attachment0}::${attachment1}` : `${attachment1}::${attachment0}`;
    keys.add(pair);
  }
  return keys;
}

function makeWeldObject(a: StudioObject, b: StudioObject, index: number): StudioObject {
  const id = `weld_${Date.now().toString(36)}_${index}_${Math.random().toString(36).slice(2, 5)}`;
  const dist = Math.hypot(
    a.position.x - b.position.x,
    a.position.y - b.position.y,
    a.position.z - b.position.z
  );
  return {
    id,
    name: `Weld_${a.name}_${b.name}`,
    type: 'constraint',
    position: {
      x: Number(((a.position.x + b.position.x) * 0.5).toFixed(2)),
      y: Number(((a.position.y + b.position.y) * 0.5).toFixed(2)),
      z: Number(((a.position.z + b.position.z) * 0.5).toFixed(2))
    },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#c084fc',
    anchored: true,
    canCollide: false,
    constraint: {
      kind: 'weld',
      attachment0: a.id,
      attachment1: b.id,
      stiffness: 1,
      damping: 0.2,
      restLength: Number(dist.toFixed(3)),
      axis: { x: 0, y: 1, z: 0 }
    }
  };
}

/** Finds all touching weldable parts around `movedId` and creates missing weld constraints. */
export function buildAutoWeldConstraints(
  objects: StudioObject[],
  movedId: string,
  tolerance = 0.08
): StudioObject[] {
  const moved = objects.find((o) => o.id === movedId);
  if (!moved || !isWeldablePart(moved)) return [];

  const existing = existingWeldPairKeys(objects);
  const created: StudioObject[] = [];

  for (const other of objects) {
    if (other.id === moved.id || !isWeldablePart(other)) continue;
    if (!arePartsTouching(moved, other, tolerance)) continue;
    const pair = moved.id < other.id ? `${moved.id}::${other.id}` : `${other.id}::${moved.id}`;
    if (existing.has(pair)) continue;
    existing.add(pair);
    created.push(makeWeldObject(moved, other, created.length));
  }

  return created;
}

/** Explicitly welds all selected parts rigidly to the primary selected part. */
export function buildSelectionWeldConstraints(
  objects: StudioObject[],
  selectedIds: string[]
): StudioObject[] {
  const parts = objects.filter((o) => selectedIds.includes(o.id) && isWeldablePart(o));
  if (parts.length < 2) return [];

  const primary = parts[0];
  const existing = existingWeldPairKeys(objects);
  const created: StudioObject[] = [];

  for (let i = 1; i < parts.length; i++) {
    const target = parts[i];
    const pair = primary.id < target.id ? `${primary.id}::${target.id}` : `${target.id}::${primary.id}`;
    if (existing.has(pair)) continue;
    existing.add(pair);
    created.push(makeWeldObject(primary, target, created.length));
  }
  return created;
}
