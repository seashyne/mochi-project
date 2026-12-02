// HTML5 Drag-and-Drop protocol and 3D world instantiation for Studio Models, Parts, Kits, and Assets.

import { buildMapKitObjects, getMapKitItem } from '@/engine/studio/mapKitCatalog';
import { OBJECT_TYPE_DEFAULTS, type StudioObject, type StudioObjectType, type StudioVec3 } from '@/engine/studio/types';
import type { ToolboxEntry } from './StudioPublicToolboxPanel';
import { instantiateToolboxEntry } from './toolboxCommunityPrefabs';

export const STUDIO_DROP_MIME = 'application/x-mochi-studio-drop';
const TEXT_PREFIX = 'mochi-drop:';

export type StudioDropPayload =
  | { kind: 'kit'; kitId: string; label: string }
  | { kind: 'prefab'; entry: ToolboxEntry; label: string }
  | { kind: 'part'; objectType: StudioObjectType; label: string }
  | { kind: 'asset'; name: string; url?: string; accessId?: string; label: string };

let activeDrag: StudioDropPayload | null = null;

export function setStudioDropPayload(
  dataTransfer: DataTransfer | null,
  payload: StudioDropPayload
): void {
  activeDrag = payload;
  if (!dataTransfer) return;
  const encoded = JSON.stringify(payload);
  try {
    dataTransfer.setData(STUDIO_DROP_MIME, encoded);
    dataTransfer.setData('text/plain', `${TEXT_PREFIX}${encoded}`);
    dataTransfer.effectAllowed = 'copy';
  } catch {
    /* ignore restricted DataTransfer in synthetic tests */
  }
}

export function clearStudioDropPayload(): void {
  activeDrag = null;
}

export function peekStudioDropPayload(dataTransfer?: DataTransfer | null): StudioDropPayload | null {
  if (activeDrag) return activeDrag;
  if (!dataTransfer) return null;
  if (Array.from(dataTransfer.types ?? []).includes(STUDIO_DROP_MIME)) {
    return { kind: 'part', objectType: 'block', label: '3D Item' };
  }
  return null;
}

export function readStudioDropPayload(dataTransfer: DataTransfer | null): StudioDropPayload | null {
  if (dataTransfer) {
    const raw = dataTransfer.getData(STUDIO_DROP_MIME);
    if (raw) {
      try {
        return JSON.parse(raw) as StudioDropPayload;
      } catch {
        /* fall through */
      }
    }
    const text = dataTransfer.getData('text/plain');
    if (text && text.startsWith(TEXT_PREFIX)) {
      try {
        return JSON.parse(text.slice(TEXT_PREFIX.length)) as StudioDropPayload;
      } catch {
        /* fall through */
      }
    }
  }
  return activeDrag;
}

function offsetPrefabEntry(entry: ToolboxEntry, worldPos: StudioVec3): ToolboxEntry {
  const payload = entry.payload ?? {};
  const basePos = (payload.position as Partial<StudioVec3> | undefined) ?? { x: 0, y: 1, z: 0 };
  const bx = basePos.x ?? 0;
  const by = basePos.y ?? 1;
  const bz = basePos.z ?? 0;
  const dx = worldPos.x - bx;
  const dz = worldPos.z - bz;
  const dy = worldPos.y;

  const shiftedChildren = Array.isArray(payload.children)
    ? (payload.children as Record<string, unknown>[]).map((child) => {
        const cPos = (child.position as Partial<StudioVec3> | undefined) ?? { x: bx, y: by, z: bz };
        return {
          ...child,
          position: {
            x: Number(((cPos.x ?? bx) + dx).toFixed(2)),
            y: Number(((cPos.y ?? by) + dy).toFixed(2)),
            z: Number(((cPos.z ?? bz) + dz).toFixed(2))
          }
        };
      })
    : undefined;

  return {
    ...entry,
    payload: {
      ...payload,
      position: {
        x: Number(worldPos.x.toFixed(2)),
        y: Number((by + dy).toFixed(2)),
        z: Number(worldPos.z.toFixed(2))
      },
      ...(shiftedChildren ? { children: shiftedChildren } : {})
    }
  };
}

export function instantiateDroppedPayload(
  payload: StudioDropPayload,
  worldPos: StudioVec3,
  addObject: (type: StudioObjectType, preset?: StudioObject) => void,
  selectIds?: (ids: string[]) => void
): { label: string; count: number } {
  if (payload.kind === 'kit') {
    const item = getMapKitItem(payload.kitId);
    if (!item) return { label: payload.label, count: 0 };
    const built = buildMapKitObjects(item, worldPos, 0);
    for (const obj of built) addObject(obj.type, obj);
    if (built[0] && selectIds) selectIds([built[0].id]);
    return { label: item.name, count: built.length };
  }

  if (payload.kind === 'prefab') {
    const shifted = offsetPrefabEntry(payload.entry, worldPos);
    const createdIds: string[] = [];
    const count = instantiateToolboxEntry(shifted, (type, preset) => {
      if (preset?.id) createdIds.push(preset.id);
      addObject(type, preset);
    });
    if (createdIds[0] && selectIds) selectIds([createdIds[0]]);
    return { label: payload.entry.name, count };
  }

  if (payload.kind === 'asset') {
    const id = `model_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    addObject('model', {
      id,
      type: 'model',
      name: payload.name,
      position: { x: Number(worldPos.x.toFixed(2)), y: Number((worldPos.y + 1).toFixed(2)), z: Number(worldPos.z.toFixed(2)) },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: '#cbd5e1',
      anchored: true,
      canCollide: true,
      ...(payload.url ? { modelUrl: payload.url } : {}),
      ...(payload.accessId ? { modelAccessId: payload.accessId } : {})
    });
    selectIds?.([id]);
    return { label: payload.name, count: 1 };
  }

  const defaults = OBJECT_TYPE_DEFAULTS[payload.objectType];
  const id = `part_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const halfY = (defaults?.defaultScale?.y ?? 2) / 2;
  addObject(payload.objectType, {
    id,
    type: payload.objectType,
    name: defaults?.label ?? payload.label,
    position: {
      x: Number(worldPos.x.toFixed(2)),
      y: Number((worldPos.y + halfY).toFixed(2)),
      z: Number(worldPos.z.toFixed(2))
    },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...(defaults?.defaultScale ?? { x: 2, y: 2, z: 2 }) },
    color: defaults?.defaultColor ?? '#00a2ff',
    anchored: true,
    canCollide: true
  });
  selectIds?.([id]);
  return { label: defaults?.label ?? payload.label, count: 1 };
}
