// Viewport pointer, terrain brush hover/sculpt, and raycast selection wiring
// extracted from StudioScene to keep the scene coordinator concise (<300 lines).

import * as THREE from 'three';
import type { TerrainBrush, TerrainData } from './advancedTypes';
import type { StudioObject, StudioVec3 } from './types';
import { StudioCameraRig, attachStudioPointer } from './studioViewportInput';
import { hoverTerrainAt, sculptTerrainAt, selectionIdAt } from './studioInteraction';
import { updateTerrainBrushCursor } from './terrainWaterAndPhysics';
import { raycastMapSurface, updateMapPlacementGhost, type MapPlacementConfig } from './mapPlacement';

export interface StudioScenePointerHost {
  canvas: HTMLCanvasElement;
  getScene: () => THREE.Scene | null;
  getCamera: () => THREE.PerspectiveCamera | null;
  getEntries: () => Map<string, { data: StudioObject; mesh: THREE.Object3D }>;
  getBrush: () => TerrainBrush | null;
  getMapPlacement?: () => MapPlacementConfig | null;
  onMapPlace?: (pos: StudioVec3, yawRad: number, kitId: string) => void;
  isGizmoBusy: () => boolean;
  onDragEnd: () => void;
  getCameraRig: () => StudioCameraRig | null;
  isFlyMode: () => boolean;
  onSelectSingle: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onClearSelect: () => void;
  onTerrainUpdate: (id: string, terrain: TerrainData) => void;
}

export function attachStudioScenePointer(host: StudioScenePointerHost): () => void {
  const { canvas } = host;

  const sculptAt = (clientX: number, clientY: number) => {
    const brush = host.getBrush();
    const hit = sculptTerrainAt(host.getCamera(), host.getEntries(), canvas, clientX, clientY, brush);
    if (!hit) return;
    updateTerrainBrushCursor(host.getScene(), hit.cursor, brush);
    host.onTerrainUpdate(hit.id, hit.terrain);
  };

  const onMove = (e: PointerEvent) => {
    const brush = host.getBrush();
    if (brush) {
      const hover = hoverTerrainAt(host.getCamera(), host.getEntries(), canvas, e.clientX, e.clientY);
      updateTerrainBrushCursor(host.getScene(), hover, brush);
      return;
    }
    const placement = host.getMapPlacement?.();
    if (placement) {
      const hit = raycastMapSurface(host.getCamera(), host.getEntries(), canvas, e.clientX, e.clientY, placement.gridSnap);
      updateMapPlacementGhost(host.getScene(), hit, placement);
    }
  };

  const onLeave = () => {
    updateTerrainBrushCursor(host.getScene(), null, null);
    updateMapPlacementGhost(host.getScene(), null, null);
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  const detachBase = attachStudioPointer(canvas, {
    isGizmoBusy: host.isGizmoBusy,
    onPrimaryDown: (event) => {
      if (host.getBrush()) {
        sculptAt(event.clientX, event.clientY);
        return true;
      }
      const placement = host.getMapPlacement?.();
      if (placement) {
        const hit = raycastMapSurface(host.getCamera(), host.getEntries(), canvas, event.clientX, event.clientY, placement.gridSnap);
        if (hit) host.onMapPlace?.(hit, (placement.rotationDeg * Math.PI) / 180, placement.kitId);
        return true;
      }
      const id = selectionIdAt(host.getCamera(), host.getEntries(), canvas, event.clientX, event.clientY);
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      if (id) {
        if (additive) host.onToggleSelect(id);
        else host.onSelectSingle(id);
      } else if (!additive) {
        host.onClearSelect();
      }
      return false;
    },
    onDragMove: (event) => {
      if (host.getBrush()) sculptAt(event.clientX, event.clientY);
    },
    onDragEnd: host.onDragEnd,
    orbit: (dx, dy) => host.getCameraRig()?.orbit(dx, dy),
    pan: (dx, dy) => host.getCameraRig()?.pan(dx, dy),
    zoom: (delta) => host.getCameraRig()?.zoom(delta),
    onKeyChange: (key, down) => host.getCameraRig()?.setKey(key, down),
    onKeyClear: () => host.getCameraRig()?.clearKeys(),
    flyEnabled: host.isFlyMode
  });

  return () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
    detachBase();
  };
}
