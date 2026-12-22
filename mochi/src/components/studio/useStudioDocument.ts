// Studio document state: owns the object list, selection set and every mutation.
// All edits funnel through the history store so undo/redo covers the whole editor.

import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioScene } from '../../engine/studio/studioScene';
import { StudioObject, StudioObjectType, StudioVec3 } from '../../engine/studio/types';
import type { StudioServiceId } from '../../engine/studio/services';
import { collectClipboard, offsetClipboard, remapClipboard } from '../../engine/studio/studioClipboard';
import type { TransformUpdate } from '../../engine/studio/multiTransform';
import { createStudioObjectInstance } from './studioObjectFactory';
import { buildGroupedModel, collectWithDescendants } from './studioDocumentHelpers';
import { useTerrainTransaction } from './useTerrainTransaction';
import { useStudioPatchHistory, type CommitOptions } from './useStudioPatchHistory';

export { collectWithDescendants };

export interface StudioDocumentApi {
  objects: StudioObject[];
  selectedIds: string[];
  selectedId: string | null;
  selectedObject: StudioObject | null;
  isDirty: boolean;
  commitTerrain: ReturnType<typeof useTerrainTransaction>;
  canUndo: boolean;
  canRedo: boolean;
  clipboardCount: number;
  markSaved: () => void;
  copyObjects: (ids: string[]) => void;
  cutObjects: (ids: string[]) => void;
  pasteObjects: (target?: { parentId?: string | null; serviceId?: StudioServiceId }) => string[];
  transformMany: (updates: TransformUpdate[]) => void;
  insertGroup: (parts: StudioObject[]) => void;
  addObject: (type: StudioObjectType, preset?: Partial<StudioObject>) => string;
  updateObject: (id: string, updates: Partial<StudioObject>, options?: CommitOptions) => void;
  reparentObject: (id: string, parentId: string | null, serviceId?: StudioServiceId) => void;
  transformObject: (id: string, transform: { position: StudioVec3; rotation: StudioVec3; scale: StudioVec3 }) => void;
  deleteObjects: (ids: string[]) => void;
  duplicateObjects: (ids: string[]) => string[];
  toggleAnchor: (id: string) => void;
  groupSelected: (id: string) => void;
  ungroupSelected: (modelId: string) => void;
  select: (ids: string[]) => void;
  /** Selects one part and frames it in the viewport. */
  focusObject: (id: string) => void;
  toggleSelect: (id: string) => void;
  selectAll: () => void;
  replaceObjects: (objects: StudioObject[]) => void;
  /** Applies an authoritative remote snapshot without resetting selection. */
  applyRemoteObjects: (objects: StudioObject[]) => void;
  undo: () => void;
  redo: () => void;
}

let sequence = 0;

function nextObjectId(type: string): string {
  sequence += 1;
  return `obj_${type}_${Date.now()}_${sequence}`;
}

export function useStudioDocument(sceneEngine: StudioScene, initial: StudioObject[]): StudioDocumentApi {
  const { objects, rebuildRevision, canUndo, canRedo, commit, replace, undo, redo } = useStudioPatchHistory(initial);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial[0] ? [initial[0].id] : []);
  const [isDirty, setIsDirty] = useState(false);
  const clipboardRef = useRef<StudioObject[]>([]);
  const pasteCountRef = useRef(0);
  const [clipboardCount, setClipboardCount] = useState(0);

  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const selectedRef = useRef(selectedIds);
  selectedRef.current = selectedIds;
  // Start at -1 so the first effect run mirrors the initial objects into the
  // scene: StudioPage seeds them before the canvas init creates the scene.
  const appliedRevision = useRef(-1);

  // Undo, redo and remote loads rebuild the mirror; ordinary edits and gizmo drags mutate incrementally.
  useEffect(() => {
    if (rebuildRevision === appliedRevision.current) return;
    appliedRevision.current = rebuildRevision;
    const kept = selectedRef.current.filter((id) => objectsRef.current.some((o) => o.id === id));
    sceneEngine.replaceAll(objectsRef.current);
    if (kept.length !== selectedRef.current.length) setSelectedIds(kept);
    sceneEngine.selectObjects(kept);
  }, [rebuildRevision, sceneEngine]);

  const addObject = useCallback((type: StudioObjectType, preset?: Partial<StudioObject>): string => {
    const newId = preset?.id ?? nextObjectId(type);
    const newObj = createStudioObjectInstance(type, newId, objectsRef.current.length + 1, preset);
    commit((prev) => [...prev, newObj]);
    sceneEngine.addObject(newObj);
    setSelectedIds([newId]);
    setIsDirty(true);
    return newId;
  }, [commit, sceneEngine]);

  // A multi-part model has one undo entry and always selects its root.
  const insertGroup = useCallback((parts: StudioObject[]) => {
    if (!parts.length) return;
    const added = parts.map((part, i) =>
      createStudioObjectInstance(part.type, part.id, objectsRef.current.length + i + 1, part));
    commit(prev => [...prev, ...added]);
    added.forEach(part => sceneEngine.addObject(part));
    const ids = [added[0].id];
    setSelectedIds(ids);
    sceneEngine.selectObjects(ids, true);
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const updateObject = useCallback((id: string, updates: Partial<StudioObject>, options?: CommitOptions) => {
    commit((prev) => prev.map((o) => (o.id === id ? { ...o, ...updates } : o)), options);
    sceneEngine.updateObject(id, updates);
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const reparentObject = useCallback((id: string, parentId: string | null, serviceId?: StudioServiceId) => {
    if (id === parentId) return;
    const descendants = collectWithDescendants(objectsRef.current, [id]);
    if (parentId && descendants.has(parentId)) return;
    const subtree = serviceId ? descendants : null;
    commit((prev) =>
      prev.map((o) => {
        if (o.id === id) return { ...o, parentId, ...(serviceId ? { serviceId } : {}) };
        if (subtree?.has(o.id) && serviceId) return { ...o, serviceId };
        return o;
      })
    );
    sceneEngine.updateObject(id, { parentId, ...(serviceId ? { serviceId } : {}) });
    if (subtree && serviceId) {
      subtree.forEach((cid) => { if (cid !== id) sceneEngine.updateObject(cid, { serviceId }); });
    }
    setIsDirty(true);
  }, [commit, sceneEngine]);

  // Gizmo drags fire per frame; the merge key collapses a whole drag into one undo step.
  const transformObject = useCallback((id: string, transform: { position: StudioVec3; rotation: StudioVec3; scale: StudioVec3 }) => {
    commit((prev) => prev.map((o) => (o.id === id ? { ...o, ...transform } : o)), { mergeKey: `transform:${id}` });
    setIsDirty(true);
  }, [commit]);

  const deleteObjects = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const doomed = collectWithDescendants(objectsRef.current, ids);
    commit((prev) => prev.filter((o) => !doomed.has(o.id)));
    doomed.forEach((id) => sceneEngine.removeObject(id));
    setSelectedIds((prev) => prev.filter((id) => !doomed.has(id)));
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const duplicateObjects = useCallback((ids: string[]): string[] => {
    const source = collectClipboard(objectsRef.current, ids);
    if (source.length === 0) return [];
    const clones = offsetClipboard(remapClipboard(source, nextObjectId), 1).map((clone) => ({
      ...clone,
      name: clone.parentId ? clone.name : `${clone.name}_Copy`
    }));
    commit((prev) => [...prev, ...clones]);
    clones.forEach((clone) => sceneEngine.addObject(clone));
    const roots = clones.filter((c) => !c.parentId || !clones.some((p) => p.id === c.parentId));
    const nextSel = (roots.length > 0 ? roots : clones).map((c) => c.id);
    setSelectedIds(nextSel);
    setIsDirty(true);
    return nextSel;
  }, [commit, sceneEngine]);

  const copyObjects = useCallback((ids: string[]) => {
    clipboardRef.current = collectClipboard(objectsRef.current, ids);
    pasteCountRef.current = 0;
    setClipboardCount(clipboardRef.current.length);
  }, []);

  const cutObjects = useCallback((ids: string[]) => {
    copyObjects(ids);
    deleteObjects(ids);
  }, [copyObjects, deleteObjects]);

  const pasteObjects = useCallback((target?: { parentId?: string | null; serviceId?: StudioServiceId }): string[] => {
    const source = clipboardRef.current;
    if (source.length === 0) return [];
    pasteCountRef.current += 1;
    const remapped = offsetClipboard(remapClipboard(source, nextObjectId), pasteCountRef.current);
    const idSet = new Set(remapped.map((c) => c.id));
    const clones = target
      ? remapped.map((c) => {
          const isRoot = !c.parentId || !idSet.has(c.parentId);
          return {
            ...c,
            ...(isRoot && target.parentId !== undefined ? { parentId: target.parentId } : {}),
            ...(target.serviceId ? { serviceId: target.serviceId } : {})
          };
        })
      : remapped;
    commit((prev) => [...prev, ...clones]);
    clones.forEach((clone) => sceneEngine.addObject(clone));
    const rootIds = clones.filter((c) => !c.parentId || !idSet.has(c.parentId)).map((c) => c.id);
    setSelectedIds(rootIds.length > 0 ? rootIds : clones.map((c) => c.id));
    setIsDirty(true);
    return clones.map((clone) => clone.id);
  }, [commit, sceneEngine]);

  const transformMany = useCallback((updates: TransformUpdate[]) => {
    if (updates.length === 0) return;
    const byId = new Map(updates.map((update) => [update.id, update.transform]));
    commit((prev) => prev.map((o) => (byId.has(o.id) ? { ...o, ...byId.get(o.id)! } : o)), { mergeKey: 'transform:multi' });
    setIsDirty(true);
  }, [commit]);

  const toggleAnchor = useCallback((id: string) => {
    const target = objectsRef.current.find((o) => o.id === id);
    if (!target) return;
    const nextAnchored = target.anchored === false;
    commit((prev) => prev.map((o) => (o.id === id ? { ...o, anchored: nextAnchored } : o)));
    sceneEngine.updateObject(id, { anchored: nextAnchored });
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const groupSelected = useCallback((id: string) => {
    const targetIds = selectedRef.current.length > 1 && selectedRef.current.includes(id)
      ? selectedRef.current
      : [id];
    const targetSet = new Set(targetIds);
    const members = objectsRef.current.filter((o) => targetSet.has(o.id));
    if (members.length === 0) return;
    const modelId = nextObjectId('model');
    const newModel = buildGroupedModel(objectsRef.current, members, modelId);
    const serviceId = newModel.serviceId ?? 'workspace';
    commit((prev) => [...prev.map((o) => (targetSet.has(o.id) ? { ...o, parentId: modelId, serviceId } : o)), newModel]);
    sceneEngine.addObject(newModel);
    members.forEach((m) => sceneEngine.updateObject(m.id, { parentId: modelId, serviceId }));
    setSelectedIds([modelId]);
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const ungroupSelected = useCallback((modelId: string) => {
    const model = objectsRef.current.find((o) => o.id === modelId);
    const nextParent = model?.parentId ?? null;
    const childIds = objectsRef.current.filter((o) => o.parentId === modelId).map((o) => o.id);
    commit((prev) => prev.filter((o) => o.id !== modelId).map((o) => (o.parentId === modelId ? { ...o, parentId: nextParent } : o)));
    sceneEngine.removeObject(modelId);
    childIds.forEach((cid) => sceneEngine.updateObject(cid, { parentId: nextParent }));
    setSelectedIds(childIds);
    setIsDirty(true);
  }, [commit, sceneEngine]);

  const select = useCallback((ids: string[]) => {
    setSelectedIds(ids);
    sceneEngine.selectObjects(ids, true);
  }, [sceneEngine]);

  const focusObject = useCallback((id: string) => { select([id]); sceneEngine.focusSelection(); }, [select, sceneEngine]);

  const selectAll = useCallback(() => {
    select(objectsRef.current.map((o) => o.id));
  }, [select]);

  const toggleSelect = useCallback((id: string) => {
    const current = selectedRef.current;
    const next = current.includes(id) ? current.filter((curr) => curr !== id) : [...current, id];
    select(next);
  }, [select]);

  const replaceObjects = useCallback((next: StudioObject[]) => {
    replace(next);
    sceneEngine.replaceAll(next);
    setSelectedIds(next[0] ? [next[0].id] : []);
    setIsDirty(false);
  }, [replace, sceneEngine]);

  // Remote snapshots rebuild the scene mirror through the revision effect but
  // keep the local selection, which must not jump while teammates edit.
  const applyRemoteObjects = useCallback((next: StudioObject[]) => {
    replace(next);
    setIsDirty(false);
  }, [replace]);

  const handleUndo = useCallback(() => { if (undo()) setIsDirty(true); }, [undo]);
  const handleRedo = useCallback(() => { if (redo()) setIsDirty(true); }, [redo]);
  const commitTerrain = useTerrainTransaction(commit, sceneEngine, nextObjectId, setSelectedIds, setIsDirty);
  const markSaved = useCallback(() => setIsDirty(false), []);

  return {
    objects, selectedIds, commitTerrain,
    selectedId: selectedIds[0] ?? null,
    selectedObject: objects.find((o) => o.id === selectedIds[0]) ?? null,
    isDirty, canUndo, canRedo, clipboardCount, markSaved,
    copyObjects, cutObjects, pasteObjects, transformMany,
    addObject, insertGroup, updateObject, reparentObject, transformObject, deleteObjects, duplicateObjects,
    toggleAnchor, groupSelected, ungroupSelected,
    select, focusObject, toggleSelect, selectAll,
    replaceObjects, applyRemoteObjects, undo: handleUndo, redo: handleRedo
  };
}
