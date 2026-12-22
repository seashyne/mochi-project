// Mount, resize, keyboard shortcuts, environment, and post-processing lifecycle
// for Studio3DCanvas, extracted for SRP <= 300 lines.

import { useEffect, useRef, type MutableRefObject } from 'react';
import { StudioScene, type SelectionCallback, type TransformCallback, type TransformSetCallback, type ViewportContextMenuCallback } from '../../engine/studio/studioScene';
import type { GizmoMode, GizmoSnapConfig, GizmoSpace } from '../../engine/studio/transformGizmo';
import { SceneEnvironment } from '../../engine/environment/SceneEnvironment';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { resolveAssetBase } from '../../config/assets';
import type { TerrainBrush, TerrainData } from '../../engine/studio/advancedTypes';
import type { MapPlacementConfig } from '../../engine/studio/mapPlacement';
import type { StudioObject } from '../../engine/studio/types';
import { useStudioCanvasPrefs } from './useStudioCanvasPrefs';
import { useJointOverlay } from './useJointOverlay';

export interface StudioCanvasLifecycleOptions {
  sceneEngine: StudioScene;
  containerRef: MutableRefObject<HTMLDivElement | null>;
  canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  objects: StudioObject[];
  selectedIds: string[];
  environment: EnvironmentState;
  brush: TerrainBrush | null;
  mapPlacement: MapPlacementConfig | null;
  flyMode: boolean;
  gizmoSpace: GizmoSpace;
  collisionsEnabled: boolean;
  snapConfig: GizmoSnapConfig;
  setSnapConfig: React.Dispatch<React.SetStateAction<GizmoSnapConfig>>;
  onSelect?: SelectionCallback;
  onSelectionSet?: (selectedIds: string[]) => void;
  onTransform?: TransformCallback;
  onTransformSet?: TransformSetCallback;
  onTerrainEdit?: (id: string, terrain: TerrainData) => void;
  onMapPlace?: (pos: { x: number; y: number; z: number }, yawRad: number, kitId: string) => void;
  onRotatePlacement?: () => void;
  onCancelPlacement?: () => void;
  onToggleGizmoSpace?: () => void;
  onDirectDragEnd?: (id: string) => void;
  onViewportContextMenu?: ViewportContextMenuCallback;
  handleSetGizmoMode: (mode: GizmoMode) => void;
}

function syncPostProcessing(sceneEngine: StudioScene, env: EnvironmentState): void {
  sceneEngine.setPostProcessingConfig?.({
    bloomEnabled: env.bloomEnabled !== false,
    bloomIntensity: env.bloomIntensity ?? 0.25,
    bloomThreshold: env.bloomThreshold ?? 1.15,
    contrast: env.contrast ?? 1.05,
    saturation: env.saturation ?? 1.15,
    tintColor: env.tintColor ?? '#ffffff'
  });
}

export function useStudioCanvasLifecycle(opts: StudioCanvasLifecycleOptions): { showViewportHud: boolean } {
  const {
    sceneEngine, containerRef, canvasRef, objects, selectedIds, environment,
    brush, mapPlacement, flyMode, gizmoSpace, collisionsEnabled, snapConfig, setSnapConfig,
    onSelect, onSelectionSet, onTransform, onTransformSet, onTerrainEdit, onMapPlace,
    onRotatePlacement, onCancelPlacement, onToggleGizmoSpace, onDirectDragEnd,
    onViewportContextMenu, handleSetGizmoMode
  } = opts;

  const environmentRef = useRef<SceneEnvironment | null>(null);
  const latestEnvironment = useRef<EnvironmentState>(environment);
  const onToggleSpaceRef = useRef(onToggleGizmoSpace);
  const objectsRef = useRef<StudioObject[]>(objects);
  const selectedIdsRef = useRef<string[]>(selectedIds);
  const flyModeRef = useRef(flyMode);
  const placementRef = useRef(mapPlacement);
  const rotatePlacementRef = useRef(onRotatePlacement);
  const cancelPlacementRef = useRef(onCancelPlacement);

  latestEnvironment.current = environment;
  onToggleSpaceRef.current = onToggleGizmoSpace;
  objectsRef.current = objects;
  selectedIdsRef.current = selectedIds;
  flyModeRef.current = flyMode;
  placementRef.current = mapPlacement;
  rotatePlacementRef.current = onRotatePlacement;
  cancelPlacementRef.current = onCancelPlacement;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    sceneEngine.init(canvas, onSelect, onTransform);
    if (objectsRef.current.length > 0) sceneEngine.replaceAll(objectsRef.current);
    sceneEngine.selectObjects(selectedIdsRef.current, true);
    sceneEngine.setSelectionSetCallback(onSelectionSet);
    sceneEngine.setTransformSetCallback?.(onTransformSet ?? null);
    syncPostProcessing(sceneEngine, latestEnvironment.current);

    const renderer = sceneEngine.getRenderer();
    const scene = sceneEngine.getScene();
    if (renderer && scene) {
      const environmentController = new SceneEnvironment(scene, latestEnvironment.current);
      environmentRef.current = environmentController;
      void environmentController.apply(latestEnvironment.current, renderer, { assetBase: resolveAssetBase() });
    }

    const syncCanvasSize = () => {
      const host = containerRef.current ?? canvas;
      const w = Math.floor(host.clientWidth || canvas.clientWidth);
      const h = Math.floor(host.clientHeight || canvas.clientHeight);
      if (w > 0 && h > 0) sceneEngine.resize(w, h);
    };
    const rafId = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(syncCanvasSize) : 0;
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
    if (resizeObserver && (containerRef.current || canvas)) resizeObserver.observe(containerRef.current ?? canvas);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !canvas.getClientRects().length || document.querySelector('dialog[open]')) return;
      const target = document.activeElement;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || (target as HTMLElement)?.isContentEditable) return;
      if (e.key === 'Escape') {
        if (placementRef.current) cancelPlacementRef.current?.();
        else sceneEngine.clearSelection();
      } else if (!e.ctrlKey && !e.metaKey && placementRef.current && (e.key === 'r' || e.key === 'R')) {
        rotatePlacementRef.current?.();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        onToggleSpaceRef.current?.();
      } else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (!e.repeat && !sceneEngine.isCameraNavigating?.() && !flyModeRef.current && (e.key === 'w' || e.key === 'W')) handleSetGizmoMode('translate');
      else if (!e.repeat && !sceneEngine.isCameraNavigating?.() && !flyModeRef.current && (e.key === 'e' || e.key === 'E')) handleSetGizmoMode('rotate');
      else if (!e.repeat && !sceneEngine.isCameraNavigating?.() && !flyModeRef.current && (e.key === 'r' || e.key === 'R')) handleSetGizmoMode('scale');
    };

    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('keydown', handleKeyDown);
      environmentRef.current?.dispose();
      environmentRef.current = null;
      sceneEngine.setTerrainBrush(null);
      sceneEngine.setTerrainEditCallback(null);
      sceneEngine.destroy();
    };
  }, [sceneEngine, containerRef, canvasRef, onSelect, onSelectionSet, onTransform, onTransformSet, handleSetGizmoMode]);

  useEffect(() => { sceneEngine.setTerrainBrush(brush); }, [sceneEngine, brush]);
  useEffect(() => { sceneEngine.setTerrainEditCallback(onTerrainEdit ?? null); }, [sceneEngine, onTerrainEdit]);
  useEffect(() => { sceneEngine.setMapPlacement?.(mapPlacement); }, [sceneEngine, mapPlacement]);
  useEffect(() => { sceneEngine.setMapPlaceCallback?.(onMapPlace ?? null); }, [sceneEngine, onMapPlace]);
  useEffect(() => { sceneEngine.setFlyMode?.(flyMode); }, [sceneEngine, flyMode]);
  useEffect(() => { sceneEngine.setGizmoSpace?.(gizmoSpace); }, [sceneEngine, gizmoSpace]);
  useEffect(() => { sceneEngine.setCollisionsEnabled?.(collisionsEnabled); }, [sceneEngine, collisionsEnabled]);
  useEffect(() => { sceneEngine.setDirectDragEndCallback?.(onDirectDragEnd ?? null); }, [sceneEngine, onDirectDragEnd]);
  useEffect(() => { sceneEngine.setSnapConfig?.(snapConfig); }, [sceneEngine, snapConfig]);
  useEffect(() => {
    sceneEngine.setContextMenuCallback?.(onViewportContextMenu ?? null);
    return () => { sceneEngine.setContextMenuCallback?.(null); };
  }, [sceneEngine, onViewportContextMenu]);

  const { showViewportHud } = useStudioCanvasPrefs(sceneEngine, setSnapConfig);
  useEffect(() => {
    syncPostProcessing(sceneEngine, environment);
    const controller = environmentRef.current;
    const renderer = sceneEngine.getRenderer();
    if (controller && renderer) void controller.apply(environment, renderer, { assetBase: resolveAssetBase() });
  }, [environment, sceneEngine]);
  useJointOverlay(sceneEngine, objects);

  return { showViewportHud };
}
