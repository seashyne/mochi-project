// Interactive 3D WebGL viewport canvas: scene bootstrap, camera tools and hints.

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { StudioScene, SelectionCallback, TransformCallback, TransformSetCallback, ViewportContextMenuCallback } from '../../engine/studio/studioScene';
import { GizmoMode, GizmoSpace, DEFAULT_SNAP_CONFIG, GizmoSnapConfig } from '../../engine/studio/transformGizmo';
import { STARTER_ENVIRONMENT, type EnvironmentState } from '../../engine/environment/environmentTypes';
import type { ViewPreset } from '../../engine/studio/studioCameraRig';
import type { TerrainBrush, TerrainData } from '../../engine/studio/advancedTypes';
import type { MapPlacementConfig } from '../../engine/studio/mapPlacement';
import type { StudioObject, StudioVec3 } from '../../engine/studio/types';
import { StudioViewportOverlay } from './StudioViewportOverlay';
import { StudioCanvasHints } from './StudioCanvasHints';
import { useStudioCanvasLifecycle } from './useStudioCanvasLifecycle';
import {
  clearStudioDropPayload,
  peekStudioDropPayload,
  readStudioDropPayload,
  type StudioDropPayload
} from './studioDragDrop';

export interface Studio3DCanvasProps {
  sceneEngine: StudioScene;
  onSelect?: SelectionCallback;
  onSelectionSet?: (selectedIds: string[]) => void;
  onTransform?: TransformCallback;
  onTransformSet?: TransformSetCallback;
  environment?: EnvironmentState;
  brush?: TerrainBrush | null;
  onTerrainEdit?: (id: string, terrain: TerrainData) => void;
  objects?: StudioObject[];
  /** Current selection, restored after the scene is rebuilt on remount. */
  selectedIds?: string[];
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  clipboardCount?: number;
  /** Card = rounded floating viewport, docked = edge-to-edge editor pane. */
  variant?: 'card' | 'docked';
  /** Controlled gizmo mode so the ribbon can drive the same tool as the overlay. */
  gizmoMode?: GizmoMode;
  onGizmoModeChange?: (mode: GizmoMode) => void;
  /** Controlled grid snapping so the ribbon and the overlay stay in sync. */
  snapping?: boolean;
  onSnappingChange?: (snapping: boolean) => void;
  mapPlacement?: MapPlacementConfig | null;
  onMapPlace?: (pos: StudioVec3, yawRad: number, kitId: string) => void;
  onRotatePlacement?: () => void;
  onCancelPlacement?: () => void;
  onDropAsset?: (payload: StudioDropPayload, worldPos: StudioVec3) => void;
  gizmoSpace?: GizmoSpace;
  onToggleGizmoSpace?: () => void;
  collisionsEnabled?: boolean;
  onToggleCollisions?: () => void;
  joinSurfaces?: boolean;
  onToggleJoinSurfaces?: () => void;
  onDirectDragEnd?: (id: string) => void;
  onViewportContextMenu?: ViewportContextMenuCallback;
}

export const Studio3DCanvas: React.FC<Studio3DCanvasProps> = ({
  sceneEngine, onSelect, onSelectionSet, onTransform, onTransformSet,
  environment = STARTER_ENVIRONMENT, brush = null, onTerrainEdit,
  objects = [], selectedIds = [], onCopy, onCut, onPaste, clipboardCount = 0,
  variant = 'card', gizmoMode, onGizmoModeChange, snapping, onSnappingChange,
  mapPlacement = null, onMapPlace, onRotatePlacement, onCancelPlacement, onDropAsset,
  gizmoSpace = 'local', onToggleGizmoSpace, collisionsEnabled = true, onToggleCollisions,
  joinSurfaces = false, onToggleJoinSurfaces, onDirectDragEnd, onViewportContextMenu
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onGizmoModeChangeRef = useRef(onGizmoModeChange);
  onGizmoModeChangeRef.current = onGizmoModeChange;

  const [internalGizmoMode, setInternalGizmoMode] = useState<GizmoMode>('translate');
  const [internalSnapping, setInternalSnapping] = useState(false);
  const activeGizmoMode = gizmoMode ?? internalGizmoMode;
  const isSnapping = snapping ?? internalSnapping;
  const [flyMode, setFlyMode] = useState(false);
  const [snapConfig, setSnapConfig] = useState<GizmoSnapConfig>(DEFAULT_SNAP_CONFIG);
  const [dropLabel, setDropLabel] = useState<string | null>(null);

  const handleSetGizmoMode = useCallback((mode: GizmoMode) => {
    setInternalGizmoMode(mode);
    sceneEngine.setGizmoMode(mode);
    onGizmoModeChangeRef.current?.(mode);
  }, [sceneEngine]);

  const handleToggleSnapping = useCallback(() => {
    const next = !isSnapping;
    setInternalSnapping(next);
    sceneEngine.setGizmoSnapping(next);
    onSnappingChange?.(next);
  }, [isSnapping, sceneEngine, onSnappingChange]);

  useEffect(() => {
    if (gizmoMode) sceneEngine.setGizmoMode(gizmoMode);
  }, [gizmoMode, sceneEngine]);

  useEffect(() => {
    if (typeof snapping === 'boolean') sceneEngine.setGizmoSnapping(snapping);
  }, [snapping, sceneEngine]);

  const handleSnapConfig = useCallback((patch: Partial<GizmoSnapConfig>) => {
    setSnapConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const { showViewportHud } = useStudioCanvasLifecycle({
    sceneEngine, containerRef, canvasRef, objects, selectedIds, environment,
    brush, mapPlacement, flyMode, gizmoSpace, collisionsEnabled, snapConfig, setSnapConfig,
    onSelect, onSelectionSet, onTransform, onTransformSet, onTerrainEdit, onMapPlace,
    onRotatePlacement, onCancelPlacement, onToggleGizmoSpace, onDirectDragEnd,
    onViewportContextMenu, handleSetGizmoMode
  });

  const isDocked = variant === 'docked';

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!onDropAsset) return;
    const preview = peekStudioDropPayload(event.dataTransfer);
    if (!preview) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (dropLabel !== preview.label) setDropLabel(preview.label);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDropLabel(null);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (!onDropAsset) return;
    const payload = readStudioDropPayload(event.dataTransfer);
    setDropLabel(null);
    clearStudioDropPayload();
    if (!payload) return;
    event.preventDefault();
    const snapStep = isSnapping ? snapConfig.translation : 0;
    const worldPos = sceneEngine.pickWorldPoint?.(event.clientX, event.clientY, snapStep) ?? { x: 0, y: 0, z: 0 };
    onDropAsset(payload, worldPos);
  };

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
      className={
        isDocked
          ? 'relative w-full h-full min-w-0 min-h-0 flex-1 overflow-hidden bg-studio-bg'
          : 'relative w-full h-full min-h-[440px] rounded-2xl overflow-hidden border border-studio-border bg-studio-bg shadow-sm flex-1'
      }
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block cursor-crosshair" />
      {dropLabel && (
        <div
          data-testid="studio-canvas-drop-overlay"
          className="pointer-events-none absolute inset-2 z-20 rounded-xl ring-2 ring-studio-accent/70 bg-studio-accent/5 flex items-end justify-center pb-5"
        >
          <span className="px-3.5 py-1.5 rounded-full bg-studio-panel/95 text-xs font-semibold text-studio-text shadow-lg">
            Drop to place <span className="text-studio-accent">{dropLabel}</span> in 3D scene
          </span>
        </div>
      )}
      {showViewportHud && (
        <StudioViewportOverlay
          activeGizmoMode={activeGizmoMode}
          onGizmoMode={handleSetGizmoMode}
          gizmoSpace={gizmoSpace}
          onToggleGizmoSpace={onToggleGizmoSpace}
          collisionsEnabled={collisionsEnabled}
          onToggleCollisions={onToggleCollisions}
          joinSurfaces={joinSurfaces}
          onToggleJoinSurfaces={onToggleJoinSurfaces}
          isSnapping={isSnapping}
          onToggleSnapping={handleToggleSnapping}
          snapConfig={snapConfig}
          onSnapConfig={handleSnapConfig}
          flyMode={flyMode}
          onToggleFly={() => setFlyMode((prev) => !prev)}
          onView={(preset: ViewPreset) => sceneEngine.getCameraRig()?.setView(preset)}
          onFocus={() => sceneEngine.focusSelection?.()}
          onCopy={onCopy} onCut={onCut} onPaste={onPaste} clipboardCount={clipboardCount}
          brush={brush} mapPlacement={mapPlacement}
          onRotatePlacement={onRotatePlacement} onCancelPlacement={onCancelPlacement}
        />
      )}
      {!isDocked && <StudioCanvasHints />}
    </div>
  );
};
