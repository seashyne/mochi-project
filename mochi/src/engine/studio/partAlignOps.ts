// Multi-part Alignment and Even Distribution operations for Studio Part Builder.

import type { StudioObject, StudioVec3 } from './types';

export type AlignAxis = 'x' | 'y' | 'z';
export type AlignMode = 'min' | 'center' | 'max';

export interface ObjectPositionPatch {
  id: string;
  updates: Partial<StudioObject>;
}

function axisBounds(obj: StudioObject, axis: AlignAxis): { min: number; max: number; half: number } {
  const half = Math.abs(obj.scale[axis]) * 0.5;
  return {
    min: obj.position[axis] - half,
    max: obj.position[axis] + half,
    half
  };
}

/**
 * Aligns 2+ selected parts along `axis` to their combined min edge, center, or max edge.
 */
export function computeAlignPatches(
  objects: StudioObject[],
  selectedIds: string[],
  axis: AlignAxis,
  mode: AlignMode
): ObjectPositionPatch[] {
  const selected = objects.filter((o) => selectedIds.includes(o.id) && !o.locked);
  if (selected.length < 2) return [];

  let groupMin = Infinity;
  let groupMax = -Infinity;
  for (const obj of selected) {
    const b = axisBounds(obj, axis);
    if (b.min < groupMin) groupMin = b.min;
    if (b.max > groupMax) groupMax = b.max;
  }
  const groupCenter = (groupMin + groupMax) * 0.5;

  const patches: ObjectPositionPatch[] = [];
  for (const obj of selected) {
    const b = axisBounds(obj, axis);
    let targetCoord = obj.position[axis];
    if (mode === 'min') targetCoord = groupMin + b.half;
    else if (mode === 'max') targetCoord = groupMax - b.half;
    else targetCoord = groupCenter;

    const nextCoord = Number(targetCoord.toFixed(3));
    if (Math.abs(nextCoord - obj.position[axis]) < 1e-4) continue;
    const position: StudioVec3 = { ...obj.position, [axis]: nextCoord };
    patches.push({ id: obj.id, updates: { position } });
  }

  return patches;
}

/**
 * Evenly distributes 3+ selected parts between the outermost endpoints along `axis`.
 */
export function computeDistributePatches(
  objects: StudioObject[],
  selectedIds: string[],
  axis: AlignAxis
): ObjectPositionPatch[] {
  const selected = objects
    .filter((o) => selectedIds.includes(o.id) && !o.locked)
    .sort((a, b) => a.position[axis] - b.position[axis]);
  if (selected.length < 3) return [];

  const first = selected[0].position[axis];
  const last = selected[selected.length - 1].position[axis];
  const step = (last - first) / (selected.length - 1);

  const patches: ObjectPositionPatch[] = [];
  for (let i = 1; i < selected.length - 1; i++) {
    const obj = selected[i];
    const nextCoord = Number((first + step * i).toFixed(3));
    if (Math.abs(nextCoord - obj.position[axis]) < 1e-4) continue;
    patches.push({
      id: obj.id,
      updates: { position: { ...obj.position, [axis]: nextCoord } }
    });
  }
  return patches;
}
