// Owns the gizmo drag lifecycle: snapshots every unlocked selected transform at drag
// start, then fans the primary object's delta out to the whole selection.

import type { StudioObject } from './types';
import type { GizmoMode, GizmoTransformEvent } from './transformGizmo';
import { computeMultiTransform, TransformSnapshot, TransformUpdate } from './multiTransform';

export interface GizmoBrokerHost {
  getSelectedIds: () => string[];
  getObject: (id: string) => StudioObject | undefined;
  getAllObjects?: () => StudioObject[];
  getMode: () => GizmoMode;
  apply: (id: string, transform: GizmoTransformEvent) => void;
}

type SingleCallback = (id: string, transform: GizmoTransformEvent) => void;
type ManyCallback = (updates: TransformUpdate[]) => void;

export class GizmoTransformBroker {
  private dragBase: TransformSnapshot | null = null;
  private onSingle: SingleCallback | null = null;
  private onMany: ManyCallback | null = null;

  constructor(private readonly host: GizmoBrokerHost) {}

  setCallbacks(onSingle: SingleCallback, onMany: ManyCallback): void {
    this.onSingle = onSingle;
    this.onMany = onMany;
  }

  setDragging(active: boolean): void {
    this.dragBase = active ? this.capture() : null;
  }

  change(transform: GizmoTransformEvent): string[] {
    const ids = this.host.getSelectedIds();
    const primaryId = ids[0];
    if (!primaryId) return [];
    const primaryObj = this.host.getObject(primaryId);
    if (primaryObj?.locked) return [];

    if (this.dragBase && this.dragBase.size > 1) {
      const updates = computeMultiTransform(this.dragBase, primaryId, transform, this.host.getMode());
      updates.forEach((update) => this.host.apply(update.id, update.transform));
      this.onMany?.(updates);
      return updates.map((u) => u.id);
    }
    this.host.apply(primaryId, transform);
    this.onSingle?.(primaryId, transform);
    return [primaryId];
  }

  private capture(): TransformSnapshot {
    const snapshot: TransformSnapshot = new Map();
    const ids = new Set(this.host.getSelectedIds());
    const all = this.host.getAllObjects?.();
    if (all && all.length > 0) {
      let grew = true;
      while (grew) {
        grew = false;
        for (const obj of all) {
          if (obj.parentId && ids.has(obj.parentId) && !ids.has(obj.id)) {
            ids.add(obj.id);
            grew = true;
          }
        }
      }
    }
    for (const id of ids) {
      const obj = this.host.getObject(id);
      if (!obj || obj.locked) continue;
      const { position, rotation, scale } = obj;
      snapshot.set(id, { position: { ...position }, rotation: { ...rotation }, scale: { ...scale } });
    }
    return snapshot;
  }
}
