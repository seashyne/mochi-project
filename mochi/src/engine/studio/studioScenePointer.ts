// Viewport pointer, terrain brush hover/sculpt, and raycast selection wiring
// extracted from StudioScene to keep the scene coordinator concise (<300 lines).

import * as THREE from 'three';
import type { TerrainBrush, TerrainData } from './advancedTypes';
import type { StudioObject } from './types';
import { StudioCameraRig, attachStudioPointer } from './studioViewportInput';
import { hoverTerrainAt, sculptTerrainAt, selectionIdAt } from './studioInteraction';
import { updateTerrainBrushCursor } from './terrainWaterAndPhysics';

export interface StudioScenePointerHost {
  canvas: HTMLCanvasElement;
  getScene: () => THREE.Scene | null;
  getCamera: () => THREE.PerspectiveCamera | null;
  getEntries: () => Map<string, { data: StudioObject; mesh: THREE.Object3D }>;
  getBrush: () => TerrainBrush | null;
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
    if (!brush) return;
    const hover = hoverTerrainAt(host.getCamera(), host.getEntries(), canvas, e.clientX, e.clientY);
    updateTerrainBrushCursor(host.getScene(), hover, brush);
  };

  canvas.addEventListener('pointermove', onMove);
  const detachBase = attachStudioPointer(canvas, {
    isGizmoBusy: host.isGizmoBusy,
    onPrimaryDown: (event) => {
      if (host.getBrush()) {
        sculptAt(event.clientX, event.clientY);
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
    detachBase();
  };
}
