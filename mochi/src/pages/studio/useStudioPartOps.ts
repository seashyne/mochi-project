// Studio Part Builder controller hook: Local/World space (Ctrl+L), Collisions,
// Join Surfaces (Auto-Weld), Align & Distribute, Lock/Unlock, and CSG Union/Subtract/Separate.

import { useCallback, useState } from 'react';
import type { GizmoSpace } from '../../engine/studio/transformGizmo';
import { computeAlignPatches, computeDistributePatches, type AlignAxis, type AlignMode } from '../../engine/studio/partAlignOps';
import { buildAutoWeldConstraints, buildSelectionWeldConstraints } from '../../engine/studio/autoWeldOps';
import { buildCsgOperationObjectAsync } from '../../engine/studio/csgNativeBridge';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import type { StudioPartOpsActions } from '../../components/studio/shell/ribbonTypes';
import type { LogFn } from './studioArchiveIo';

export interface StudioPartOpsController {
  gizmoSpace: GizmoSpace;
  collisionsEnabled: boolean;
  joinSurfaces: boolean;
  toggleGizmoSpace: () => void;
  toggleCollisions: () => void;
  toggleJoinSurfaces: () => void;
  handleDirectDragEnd: (movedId: string) => void;
  actions: StudioPartOpsActions;
}

export function useStudioPartOps(params: {
  doc: StudioDocumentApi;
  logPush: LogFn;
}): StudioPartOpsController {
  const { doc, logPush } = params;
  const [gizmoSpace, setGizmoSpace] = useState<GizmoSpace>('local');
  const [collisionsEnabled, setCollisionsEnabled] = useState(true);
  const [joinSurfaces, setJoinSurfaces] = useState(false);

  const toggleGizmoSpace = useCallback(() => {
    setGizmoSpace((prev) => {
      const next: GizmoSpace = prev === 'world' ? 'local' : 'world';
      logPush('info', 'Part', `Transform space: ${next.toUpperCase()}`);
      return next;
    });
  }, [logPush]);

  const toggleCollisions = useCallback(() => {
    setCollisionsEnabled((prev) => {
      const next = !prev;
      logPush('info', 'Part', `Part Collisions: ${next ? 'ON' : 'OFF'}`);
      return next;
    });
  }, [logPush]);

  const toggleJoinSurfaces = useCallback(() => {
    setJoinSurfaces((prev) => {
      const next = !prev;
      logPush('info', 'Part', `Join Surfaces (Auto-Weld): ${next ? 'ON' : 'OFF'}`);
      return next;
    });
  }, [logPush]);

  const handleDirectDragEnd = useCallback((movedId: string) => {
    if (!joinSurfaces) return;
    const welds = buildAutoWeldConstraints(doc.objects, movedId);
    if (welds.length === 0) return;
    for (const weld of welds) doc.addObject('constraint', weld);
    logPush('info', 'Weld', `Auto-welded ${welds.length} touching surface(s)`);
  }, [doc, joinSurfaces, logPush]);

  const handleWeldSelected = useCallback(() => {
    const welds = buildSelectionWeldConstraints(doc.objects, doc.selectedIds);
    if (welds.length === 0) return;
    for (const weld of welds) doc.addObject('constraint', weld);
    logPush('success', 'Weld', `Created ${welds.length} rigid weld(s)`);
  }, [doc, logPush]);

  const handleAlign = useCallback((axis: AlignAxis, mode: AlignMode) => {
    const patches = computeAlignPatches(doc.objects, doc.selectedIds, axis, mode);
    for (const p of patches) doc.updateObject(p.id, p.updates);
    if (patches.length > 0) logPush('info', 'Align', `Aligned ${patches.length} part(s) on ${axis.toUpperCase()} (${mode})`);
  }, [doc, logPush]);

  const handleDistribute = useCallback((axis: AlignAxis) => {
    const patches = computeDistributePatches(doc.objects, doc.selectedIds, axis);
    for (const p of patches) doc.updateObject(p.id, p.updates);
    if (patches.length > 0) logPush('info', 'Align', `Distributed ${patches.length + 2} part(s) along ${axis.toUpperCase()}`);
  }, [doc, logPush]);

  const handleCsg = useCallback((op: 'union' | 'subtract') => {
    const selected = doc.selectedIds
      .map((id) => doc.objects.find((o) => o.id === id))
      .filter((o): o is NonNullable<typeof o> => Boolean(o));
    if (selected.length < 2) return;
    void buildCsgOperationObjectAsync(selected, op).then((res) => {
      if (!res) {
        logPush('warn', 'CSG', `CSG ${op} produced an empty volume`);
        return;
      }
      doc.deleteObjects(selected.map((s) => s.id));
      doc.addObject('block', res.object);
      doc.select([res.object.id]);
      logPush('success', 'CSG', `Created ${op === 'union' ? 'Union' : 'Subtract'} solid "${res.object.name}" (${res.backend})`);
    });
  }, [doc, logPush]);

  const handleSeparate = useCallback(() => {
    const target = doc.selectedObject;
    if (!target?.csgSources || target.csgSources.length === 0) return;
    const sources = target.csgSources;
    doc.deleteObjects([target.id]);
    const restoredIds: string[] = [];
    for (const src of sources) {
      const id = `${src.id}_sep_${Math.random().toString(36).slice(2, 5)}`;
      doc.addObject(src.type, { ...src, id });
      restoredIds.push(id);
    }
    doc.select(restoredIds);
    logPush('info', 'CSG', `Separated "${target.name}" back into ${sources.length} parts`);
  }, [doc, logPush]);

  const handleToggleLock = useCallback(() => {
    if (doc.selectedIds.length === 0) return;
    const nextLocked = !Boolean(doc.selectedObject?.locked);
    for (const id of doc.selectedIds) doc.updateObject(id, { locked: nextLocked });
    logPush('info', 'Part', `${nextLocked ? 'Locked' : 'Unlocked'} ${doc.selectedIds.length} part(s)`);
  }, [doc, logPush]);

  const handleUnlockAll = useCallback(() => {
    const lockedParts = doc.objects.filter((o) => o.locked);
    for (const o of lockedParts) doc.updateObject(o.id, { locked: false });
    if (lockedParts.length > 0) logPush('info', 'Part', `Unlocked all ${lockedParts.length} locked part(s)`);
  }, [doc, logPush]);

  return {
    gizmoSpace,
    collisionsEnabled,
    joinSurfaces,
    toggleGizmoSpace,
    toggleCollisions,
    toggleJoinSurfaces,
    handleDirectDragEnd,
    actions: {
      gizmoSpace,
      onToggleGizmoSpace: toggleGizmoSpace,
      collisionsEnabled,
      onToggleCollisions: toggleCollisions,
      joinSurfaces,
      onToggleJoinSurfaces: toggleJoinSurfaces,
      isLocked: Boolean(doc.selectedObject?.locked),
      onToggleLock: handleToggleLock,
      onUnlockAll: handleUnlockAll,
      canMultiPart: doc.selectedIds.length >= 2,
      canDistribute: doc.selectedIds.length >= 3,
      canSeparate: Boolean(doc.selectedObject?.csgSources?.length),
      onCsgUnion: () => handleCsg('union'),
      onCsgSubtract: () => handleCsg('subtract'),
      onCsgSeparate: handleSeparate,
      onWeldSelected: handleWeldSelected,
      onAlign: handleAlign,
      onDistribute: handleDistribute
    }
  };
}
