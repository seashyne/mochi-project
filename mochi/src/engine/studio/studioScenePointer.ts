// Viewport pointer, surface-snapping part drag, 6-face resize handles, terrain brush,
// map stamping, RMB context-menu hook, and < 4px click-vs-orbit selection gating.

import * as THREE from 'three';
import type { TerrainBrush, TerrainData } from './advancedTypes';
import type { StudioObject, StudioVec3 } from './types';
import { StudioCameraRig, attachStudioPointer, type StudioDragEndMeta } from './studioViewportInput';
import { hoverTerrainAt, sculptTerrainAt, selectionIdAt } from './studioInteraction';
import { updateTerrainBrushCursor } from './terrainWaterAndPhysics';
import { raycastMapSurface, updateMapPlacementGhost, type MapPlacementConfig } from './mapPlacement';
import type { FaceResizeHandlesController } from './faceResizeHandles';
import type { TransformUpdate } from './multiTransform';
import { computeDirectDragGrabOffset, raycastSurfaceDragPosition } from './surfaceDrag';

export interface StudioScenePointerHost {
  canvas: HTMLCanvasElement;
  getScene: () => THREE.Scene | null;
  getCamera: () => THREE.PerspectiveCamera | null;
  getEntries: () => Map<string, { data: StudioObject; mesh: THREE.Object3D }>;
  getSelectedIds?: () => string[];
  getBrush: () => TerrainBrush | null;
  getMapPlacement?: () => MapPlacementConfig | null;
  onMapPlace?: (pos: StudioVec3, yawRad: number, kitId: string) => void;
  getGizmoMode?: () => 'translate' | 'rotate' | 'scale';
  getSnapStep?: () => number | null;
  getScaleSnapStep?: () => number | null;
  isCollisionsEnabled?: () => boolean;
  getFaceHandles?: () => FaceResizeHandlesController | null;
  onFaceResize?: (id: string, transform: { position: StudioVec3; rotation: StudioVec3; scale: StudioVec3 }) => void;
  onFaceResizeSet?: (updates: TransformUpdate[]) => void;
  onDirectDrag?: (id: string, position: StudioVec3) => void;
  onDirectDragEnd?: (id: string) => void;
  isGizmoBusy: () => boolean;
  onDragEnd: () => void;
  onContextMenu?: (hitObjectId: string | null, clientX: number, clientY: number) => void;
  onViewportContextMenu?: (hitObjectId: string | null, clientX: number, clientY: number) => void;
  getCameraRig: () => StudioCameraRig | null;
  isFlyMode: () => boolean;
  onNavigationStateChange?: (active: boolean) => void;
  onSelectSingle: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onClearSelect: () => void;
  onTerrainUpdate: (id: string, terrain: TerrainData) => void;
}

export function attachStudioScenePointer(host: StudioScenePointerHost): () => void {
  const { canvas } = host;

  let directDrag: {
    id: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    grabOffset: { x: number; y: number; z: number };
  } | null = null;
  let pendingClick: { kind: 'select' | 'toggle' | 'clear'; id: string | null } | null = null;

  const sculptAt = (clientX: number, clientY: number) => {
    const brush = host.getBrush();
    const hit = sculptTerrainAt(host.getCamera(), host.getEntries(), canvas, clientX, clientY, brush, brush?.targetId);
    if (!hit) return;
    updateTerrainBrushCursor(host.getScene(), hit.cursor, brush);
    host.onTerrainUpdate(hit.id, hit.terrain);
  };

  const onMove = (e: PointerEvent) => {
    const handles = host.getFaceHandles?.();
    if (handles?.updateHover(host.getCamera(), canvas, e.clientX, e.clientY)) {
      canvas.style.cursor = 'grab';
      return;
    }
    if (canvas.style.cursor === 'grab') canvas.style.cursor = '';

    const brush = host.getBrush();
    if (brush) {
      const hover = hoverTerrainAt(host.getCamera(), host.getEntries(), canvas, e.clientX, e.clientY, brush.targetId);
      updateTerrainBrushCursor(host.getScene(), hover, brush);
      return;
    }
    const placement = host.getMapPlacement?.();
    if (placement) {
      const hit = raycastMapSurface(host.getCamera(), host.getEntries(), canvas, e.clientX, e.clientY, placement.gridSnap);
      updateMapPlacementGhost(host.getScene(), hit, placement);
    }
  };

  canvas.addEventListener('pointermove', onMove);
  const detachBase = attachStudioPointer(canvas, {
    isGizmoBusy: () => host.isGizmoBusy(),
    onPrimaryDown: (event) => {
      directDrag = null;
      pendingClick = null;
      const handles = host.getFaceHandles?.();
      if (handles?.beginDrag(host.getCamera(), canvas, event.clientX, event.clientY)) {
        canvas.style.cursor = 'grabbing';
        return true;
      }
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
        const entry = host.getEntries().get(id);
        if (entry?.data.locked) return false;
        const selected = host.getSelectedIds?.() ?? [];
        const keepMulti = !additive && selected.length > 1 && selected.includes(id);
        const isGroundSlab =
          entry &&
          (entry.data.type === 'terrain' ||
            entry.data.id === 'baseplate_grid_platform' ||
            entry.data.name === 'Baseplate' ||
            ((entry.data.type === 'platform' || entry.data.type === 'block') &&
              Math.abs(entry.data.scale.x) >= 16 &&
              Math.abs(entry.data.scale.z) >= 16));
        const canDragPart =
          !additive &&
          !keepMulti &&
          entry &&
          !isGroundSlab &&
          (host.getGizmoMode?.() ?? 'translate') === 'translate';
        if (canDragPart && host.onDirectDrag) {
          host.onSelectSingle(id);
          directDrag = {
            id,
            startClientX: event.clientX,
            startClientY: event.clientY,
            moved: false,
            grabOffset: computeDirectDragGrabOffset({
              camera: host.getCamera(),
              canvas,
              mesh: entry.mesh,
              entryPos: entry.data.position,
              clientX: event.clientX,
              clientY: event.clientY
            })
          };
          return true;
        }
        // Orbitable surface / non-drag click: defer selection change until stationary pointerup (< 4px).
        if (!keepMulti) {
          pendingClick = { kind: additive ? 'toggle' : 'select', id };
        }
      } else if (!additive) {
        pendingClick = { kind: 'clear', id: null };
      }
      return false;
    },
    onDragMove: (event) => {
      const handles = host.getFaceHandles?.();
      if (handles?.isDragging()) {
        const resized = handles.updateDrag(
          host.getCamera(),
          canvas,
          event.clientX,
          event.clientY,
          event.ctrlKey || event.metaKey,
          host.getScaleSnapStep?.() ?? null
        );
        if (resized) {
          if (resized.updates.length > 1 && host.onFaceResizeSet) {
            host.onFaceResizeSet(resized.updates);
          } else if (resized.updates.length > 1 && host.onFaceResize) {
            for (const u of resized.updates) host.onFaceResize(u.id, u.transform);
          } else {
            host.onFaceResize?.(resized.id, {
              position: resized.position,
              rotation: resized.rotation,
              scale: resized.scale
            });
          }
        }
        return;
      }
      if (host.getBrush()) {
        sculptAt(event.clientX, event.clientY);
        return;
      }
      if (!directDrag || !host.onDirectDrag) return;
      const dist = Math.hypot(event.clientX - directDrag.startClientX, event.clientY - directDrag.startClientY);
      if (!directDrag.moved && dist < 4) return;
      directDrag.moved = true;
      const camera = host.getCamera();
      const draggedEntry = host.getEntries().get(directDrag.id);
      if (!camera || !draggedEntry) return;
      const nextPos = raycastSurfaceDragPosition({
        camera,
        canvas,
        entries: host.getEntries(),
        clientX: event.clientX,
        clientY: event.clientY,
        dragged: draggedEntry.data,
        snapStep: host.getSnapStep?.() ?? null,
        collisionsEnabled: host.isCollisionsEnabled?.() ?? true,
        grabOffset: directDrag.grabOffset
      });
      if (nextPos) host.onDirectDrag(directDrag.id, nextPos);
    },
    onDragEnd: (meta?: StudioDragEndMeta) => {
      const handles = host.getFaceHandles?.();
      if (handles?.isDragging()) {
        handles.endDrag();
        canvas.style.cursor = '';
      }
      const draggedId = directDrag?.moved ? directDrag.id : null;
      directDrag = null;
      const click = pendingClick;
      pendingClick = null;
      if (click && meta && !meta.cancelled && meta.button === 0 && !meta.moved) {
        if (click.kind === 'clear') host.onClearSelect();
        else if (click.kind === 'toggle' && click.id) host.onToggleSelect(click.id);
        else if (click.kind === 'select' && click.id) host.onSelectSingle(click.id);
      }
      if (draggedId) host.onDirectDragEnd?.(draggedId);
      host.onDragEnd();
    },
    onRightClick: (clientX, clientY) => {
      const contextMenuCb = host.onContextMenu ?? host.onViewportContextMenu;
      if (!contextMenuCb) return;
      const hitId = selectionIdAt(host.getCamera(), host.getEntries(), canvas, clientX, clientY) ?? null;
      contextMenuCb(hitId, clientX, clientY);
    },
    orbit: (dx, dy) => host.getCameraRig()?.orbit(dx, dy),
    look: (dx, dy) => host.getCameraRig()?.look(dx, dy),
    pan: (dx, dy) => host.getCameraRig()?.pan(dx, dy),
    zoom: (delta) => host.getCameraRig()?.zoom(delta),
    onWheelZoom: (wheelEvent) => {
      const rig = host.getCameraRig();
      if (!rig) return;
      const cam = host.getCamera();
      let rayDir: THREE.Vector3 | null = null;
      if (cam) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndc = new THREE.Vector2(
            ((wheelEvent.clientX - rect.left) / rect.width) * 2 - 1,
            -((wheelEvent.clientY - rect.top) / rect.height) * 2 + 1
          );
          const rc = new THREE.Raycaster();
          rc.setFromCamera(ndc, cam);
          rayDir = rc.ray.direction;
        }
      }
      rig.dollyZoom(wheelEvent.deltaY, rayDir, Boolean(wheelEvent.shiftKey));
    },
    onKeyChange: (key, down) => host.getCameraRig()?.setKey(key, down),
    onKeyClear: () => host.getCameraRig()?.clearKeys(),
    onNavigationStateChange: host.onNavigationStateChange,
    flyEnabled: host.isFlyMode
  });

  return () => {
    canvas.removeEventListener('pointermove', onMove);
    detachBase();
  };
}
