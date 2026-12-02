// Map Designer hook: manages 3D click-to-place mode, multi-part kit stamping,
// ground-drop/align layout tools, minimap focus, and 1-click full map blueprints.

import { useCallback, useState } from 'react';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { generateMapBlueprint, type MapBlueprintId } from '../../engine/studio/mapBlueprints';
import { buildMapKitObjects, getMapKitItem } from '../../engine/studio/mapKitCatalog';
import type { MapPlacementConfig } from '../../engine/studio/mapPlacement';
import {
  computeDropGroundUpdates,
  computeRotateSelection90Updates,
  computeSnapSelectionGridUpdates
} from '../../engine/studio/mapLayoutOps';
import type { StudioScene } from '../../engine/studio/studioScene';
import type { StudioVec3 } from '../../engine/studio/types';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import {
  instantiateDroppedPayload,
  type StudioDropPayload
} from '../../components/studio/studioDragDrop';
import type { LogFn } from './studioArchiveIo';

export interface StudioMapDesignerController {
  placement: MapPlacementConfig | null;
  setPlacement: (next: MapPlacementConfig | null) => void;
  rotatePlacement: () => void;
  cancelPlacement: () => void;
  handleMapPlace: (worldPos: StudioVec3, yawRad: number, kitId: string) => void;
  handleDropAsset: (payload: StudioDropPayload, worldPos: StudioVec3) => void;
  handleGenerateBlueprint: (id: MapBlueprintId) => void;
  handleDropSelectedToGround: () => void;
  handleRotateSelected90: () => void;
  handleSnapSelectedToGrid: (gridSize: number) => void;
  handleFocusWorldPoint: (x: number, y: number, z: number) => void;
}

export function useStudioMapDesigner(params: {
  doc: StudioDocumentApi;
  sceneEngine: StudioScene;
  setTitle: (title: string) => void;
  setDescription: (desc: string) => void;
  updateEnvironment: (patch: Partial<EnvironmentState>) => void;
  onExitSculpting: () => void;
  logPush: LogFn;
}): StudioMapDesignerController {
  const { doc, sceneEngine, setTitle, setDescription, updateEnvironment, onExitSculpting, logPush } = params;
  const [placement, setPlacementState] = useState<MapPlacementConfig | null>(null);

  const setPlacement = useCallback((next: MapPlacementConfig | null) => {
    if (next) onExitSculpting();
    setPlacementState(next);
  }, [onExitSculpting]);

  const rotatePlacement = useCallback(() => {
    setPlacementState((prev) => (prev ? { ...prev, rotationDeg: (prev.rotationDeg + 90) % 360 } : prev));
  }, []);

  const cancelPlacement = useCallback(() => setPlacementState(null), []);

  const handleMapPlace = useCallback((worldPos: StudioVec3, yawRad: number, kitId: string) => {
    const item = getMapKitItem(kitId);
    if (!item) return;
    const built = buildMapKitObjects(item, worldPos, yawRad);
    for (const obj of built) {
      doc.addObject(obj.type, obj);
    }
    if (built[0]) doc.select([built[0].id]);
    logPush('info', 'Map', `Placed ${item.name} at (${worldPos.x}, ${worldPos.y}, ${worldPos.z})`);
  }, [doc, logPush]);

  const handleDropAsset = useCallback((payload: StudioDropPayload, worldPos: StudioVec3) => {
    const result = instantiateDroppedPayload(payload, worldPos, doc.addObject, doc.select);
    if (result.count > 0) {
      logPush('info', 'Studio', `Dropped ${result.label} at (${worldPos.x}, ${worldPos.y}, ${worldPos.z})`);
    }
  }, [doc, logPush]);

  const handleGenerateBlueprint = useCallback((id: MapBlueprintId) => {
    const bp = generateMapBlueprint(id);
    setPlacementState(null);
    onExitSculpting();
    doc.replaceObjects(bp.objects);
    setTitle(bp.title);
    setDescription(bp.description);
    updateEnvironment(bp.environmentPatch);
    sceneEngine.focusWorldPoint(0, 2, 0);
    logPush('success', 'Map', `Generated playable map "${bp.title}" (${bp.objects.length} objects)`);
  }, [doc, onExitSculpting, setTitle, setDescription, updateEnvironment, sceneEngine, logPush]);

  const handleDropSelectedToGround = useCallback(() => {
    const patches = computeDropGroundUpdates(doc.objects, doc.selectedIds);
    if (patches.length === 0) return;
    for (const p of patches) doc.updateObject(p.id, p.updates);
    logPush('info', 'Map', `Dropped ${doc.selectedIds.length} object(s) to ground`);
  }, [doc, logPush]);

  const handleRotateSelected90 = useCallback(() => {
    const patches = computeRotateSelection90Updates(doc.objects, doc.selectedIds);
    for (const p of patches) doc.updateObject(p.id, p.updates);
  }, [doc]);

  const handleSnapSelectedToGrid = useCallback((gridSize: number) => {
    const patches = computeSnapSelectionGridUpdates(doc.objects, doc.selectedIds, gridSize);
    for (const p of patches) doc.updateObject(p.id, p.updates);
  }, [doc]);

  const handleFocusWorldPoint = useCallback((x: number, y: number, z: number) => {
    sceneEngine.focusWorldPoint(x, y, z);
  }, [sceneEngine]);

  return {
    placement,
    setPlacement,
    rotatePlacement,
    cancelPlacement,
    handleMapPlace,
    handleDropAsset,
    handleGenerateBlueprint,
    handleDropSelectedToGround,
    handleRotateSelected90,
    handleSnapSelectedToGrid,
    handleFocusWorldPoint
  };
}
