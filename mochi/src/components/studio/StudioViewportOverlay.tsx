// Sleek floating glassmorphic viewport HUD: tri-axis 3D gizmo pill (W/E/R +
// Snap + Focus + Space + Collide + Join) and Camera View + Fly controls.

import React, { useState } from 'react';
import {
  Crosshair, Compass, Settings2, ChevronDown, Globe2, Magnet, Grid3x3
} from 'lucide-react';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import type { GizmoMode, GizmoSnapConfig, GizmoSpace } from '../../engine/studio/transformGizmo';
import type { ViewPreset } from '../../engine/studio/studioCameraRig';
import { VIEW_PRESETS } from '../../engine/studio/studioCameraRig';
import type { TerrainBrush } from '../../engine/studio/advancedTypes';
import type { MapPlacementConfig } from '../../engine/studio/mapPlacement';
import { getMapKitItem } from '../../engine/studio/mapKitCatalog';
import {
  IconFlyCam,
  IconGizmoMove,
  IconGizmoRotate,
  IconGizmoScale,
  IconSnapGrid,
  IconTerrain,
  IconWeld
} from './icons';

export interface StudioViewportOverlayProps {
  activeGizmoMode: GizmoMode;
  onGizmoMode: (mode: GizmoMode) => void;
  gizmoSpace?: GizmoSpace;
  onToggleGizmoSpace?: () => void;
  collisionsEnabled?: boolean;
  onToggleCollisions?: () => void;
  joinSurfaces?: boolean;
  onToggleJoinSurfaces?: () => void;
  isSnapping: boolean;
  onToggleSnapping: () => void;
  snapConfig: GizmoSnapConfig;
  onSnapConfig: (patch: Partial<GizmoSnapConfig>) => void;
  flyMode: boolean;
  onToggleFly: () => void;
  onView: (preset: ViewPreset) => void;
  onFocus: () => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  clipboardCount?: number;
  brush?: TerrainBrush | null;
  mapPlacement?: MapPlacementConfig | null;
  onRotatePlacement?: () => void;
  onCancelPlacement?: () => void;
}

const pillBtn = 'studio-command min-h-7 px-2 py-1 rounded-[var(--studio-radius-control)] text-xs font-medium flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out';
const activeBtn = 'bg-studio-accent/20 text-studio-text ring-1 ring-studio-accent/45 font-semibold';
const idleBtn = 'text-studio-muted hover:text-studio-text hover:bg-studio-card/75';
const hudShell = 'flex items-center gap-0.5 p-1 rounded-[var(--studio-radius-panel)] bg-studio-panel/95 border border-studio-border/55 backdrop-blur-md text-studio-text shadow-xl';

export const StudioViewportOverlay: React.FC<StudioViewportOverlayProps> = ({
  activeGizmoMode, onGizmoMode, gizmoSpace = 'local', onToggleGizmoSpace,
  collisionsEnabled = true, onToggleCollisions, joinSurfaces = false, onToggleJoinSurfaces,
  isSnapping, onToggleSnapping, snapConfig, onSnapConfig,
  flyMode, onToggleFly, onView, onFocus, brush, mapPlacement, onRotatePlacement, onCancelPlacement
}) => {
  const [showSnap, setShowSnap] = useState(false);
  const [showViews, setShowViews] = useState(false);
  const showGrid = useStudioPreferences((s) => s.showGrid);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const gizmos: { mode: GizmoMode; key: string; icon: React.ReactNode; title: string }[] = [
    { mode: 'translate', key: 'W', icon: <IconGizmoMove className="w-4 h-4" />, title: 'Translate Gizmo [W]' },
    { mode: 'rotate', key: 'E', icon: <IconGizmoRotate className="w-4 h-4" />, title: 'Rotate Gizmo [E]' },
    { mode: 'scale', key: 'R', icon: <IconGizmoScale className="w-4 h-4" />, title: 'Scale Gizmo [R]' }
  ];

  return (
    <div className="studio-view-tools absolute inset-0 pointer-events-none">
      <div className="studio-transform-tools flex flex-col gap-1.5 items-start">
        <div
          role="toolbar"
          aria-label="Viewport transform controls"
          {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          className={hudShell}
        >
          {gizmos.map((g) => (
            <button
              key={g.mode}
              type="button"
              aria-pressed={activeGizmoMode === g.mode}
              aria-label={g.title}
              aria-keyshortcuts={g.key}
              onClick={() => onGizmoMode(g.mode)}
              title={g.title}
              className={`${pillBtn} ${activeGizmoMode === g.mode ? activeBtn : idleBtn}`}
            >
              {g.icon}
              <kbd className="font-mono text-[11px] font-semibold">{g.key}</kbd>
            </button>
          ))}
          <span role="separator" aria-orientation="vertical" className="w-px h-4 mx-0.5 bg-studio-border/60" />
          <button
            type="button"
            aria-pressed={isSnapping}
            onClick={onToggleSnapping}
            title="Toggle Grid Snapping"
            className={`${pillBtn} ${isSnapping ? 'bg-studio-warning/20 text-studio-warning ring-1 ring-studio-warning/40 font-semibold' : idleBtn}`}
          >
            <IconSnapGrid className="w-4 h-4" />
            <span>Snap</span>
          </button>
          <button
            type="button"
            aria-expanded={showSnap}
            onClick={() => { setShowViews(false); setShowSnap((prev) => !prev); }}
            title="Snap step settings"
            aria-label="Snap settings"
            className="p-1.5 rounded-[var(--studio-radius-control)] text-studio-muted hover:text-studio-text hover:bg-studio-card/75 transition-studio-transform duration-fast ease-studio-out"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <span role="separator" aria-orientation="vertical" className="w-px h-4 mx-0.5 bg-studio-border/60" />
          <button
            type="button"
            onClick={onFocus}
            title="Focus selection (F)"
            aria-label="Focus selection"
            className={`${pillBtn} ${idleBtn}`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>F</span>
          </button>
          {onToggleGizmoSpace && (
            <button
              type="button"
              data-testid="viewport-space-toggle"
              aria-pressed={gizmoSpace === 'local'}
              onClick={onToggleGizmoSpace}
              title="Toggle Local / World transform space (Ctrl+L)"
              className={`${pillBtn} ${gizmoSpace === 'local' ? activeBtn : idleBtn}`}
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span className="capitalize">{gizmoSpace}</span>
            </button>
          )}
          {onToggleCollisions && (
            <button
              type="button"
              data-testid="viewport-collisions-toggle"
              aria-pressed={collisionsEnabled}
              onClick={onToggleCollisions}
              title="Toggle collision-aware surface dragging"
              className={`${pillBtn} ${collisionsEnabled ? 'bg-studio-info/18 text-studio-info ring-1 ring-studio-info/35 font-semibold' : idleBtn}`}
            >
              <Magnet className="w-3.5 h-3.5" />
              <span>Collide</span>
            </button>
          )}
          {onToggleJoinSurfaces && (
            <button
              type="button"
              data-testid="viewport-join-toggle"
              aria-pressed={joinSurfaces}
              onClick={onToggleJoinSurfaces}
              title="Join Surfaces: auto-weld touching parts on drop"
              className={`${pillBtn} ${joinSurfaces ? 'bg-studio-success/18 text-studio-success ring-1 ring-studio-success/35 font-semibold' : idleBtn}`}
            >
              <IconWeld className="w-4 h-4" />
              <span>Join</span>
            </button>
          )}
        </div>

        {showSnap && (
          <div className="flex flex-wrap items-center gap-2.5 px-3 py-2 rounded-xl bg-studio-panel/92 border border-studio-border/55 backdrop-blur-md shadow-xl text-xs text-studio-muted">
            <span className="font-medium">Grid</span>
            <input
              type="number" min="0.1" max="16" step="0.5" value={snapConfig.translation}
              onChange={(e) => onSnapConfig({ translation: Number(e.target.value) })}
              className="w-14 px-2 py-1 rounded-md bg-studio-bg/90 border border-studio-border/50 text-studio-text tabular-nums focus:outline-none focus:border-studio-accent"
            />
            <span className="font-medium">Deg</span>
            <input
              type="number" min="1" max="90" step="5" value={snapConfig.rotationDegrees}
              onChange={(e) => onSnapConfig({ rotationDegrees: Number(e.target.value) })}
              className="w-14 px-2 py-1 rounded-md bg-studio-bg/90 border border-studio-border/50 text-studio-text tabular-nums focus:outline-none focus:border-studio-accent"
            />
            <span className="font-medium">Scale</span>
            <input
              type="number" min="0.05" max="4" step="0.05" value={snapConfig.scale}
              onChange={(e) => onSnapConfig({ scale: Number(e.target.value) })}
              className="w-14 px-2 py-1 rounded-md bg-studio-bg/90 border border-studio-border/50 text-studio-text tabular-nums focus:outline-none focus:border-studio-accent"
            />
          </div>
        )}
      </div>

      <div className="studio-camera-tools flex flex-col gap-1.5 items-end">
        <div
          role="toolbar"
          aria-label="Viewport camera and grid controls"
          {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          className={hudShell}
        >
          <button
            type="button"
            data-testid="viewport-camera-views-btn"
            aria-haspopup="menu"
            aria-expanded={showViews}
            onClick={() => { setShowSnap(false); setShowViews((prev) => !prev); }}
            title="Camera view presets"
            className={`${pillBtn} ${showViews ? activeBtn : idleBtn}`}
          >
            <Compass className="w-3.5 h-3.5 text-studio-info" />
            <span>View</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          <span role="separator" aria-orientation="vertical" className="w-px h-4 mx-0.5 bg-studio-border/60" />
          <button
            type="button"
            data-testid="viewport-grid-toggle"
            aria-pressed={showGrid}
            aria-label="Toggle workspace grid"
            onClick={() => updatePreferences({ showGrid: !showGrid })}
            title="Toggle workspace floor grid"
            className={`${pillBtn} ${showGrid ? activeBtn : idleBtn}`}
          >
            <Grid3x3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Grid</span>
          </button>
          <span role="separator" aria-orientation="vertical" className="w-px h-4 mx-0.5 bg-studio-border/60" />
          <button
            type="button"
            aria-pressed={flyMode}
            aria-label="Fly camera"
            onClick={onToggleFly}
            className={`${pillBtn} ${flyMode ? 'bg-studio-success/20 text-studio-success ring-1 ring-studio-success/40 font-semibold' : idleBtn}`}
            title="Fly camera: WASD + Q/E"
          >
            <IconFlyCam className="w-4 h-4" />
            <span>Fly</span>
          </button>
        </div>

        {showViews && (
          <div className="grid grid-cols-2 gap-1 p-1.5 rounded-xl bg-studio-panel/92 border border-studio-border/55 backdrop-blur-md shadow-xl min-w-[144px]">
            {VIEW_PRESETS.map((preset: ViewPreset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onView(preset);
                  setShowViews(false);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-medium capitalize text-studio-text/90 hover:bg-studio-accent/18 hover:text-studio-accent text-start transition-studio-transform duration-fast ease-studio-out"
              >
                {preset}
              </button>
            ))}
          </div>
        )}

        {mapPlacement && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-studio-panel/90 border border-studio-border/55 backdrop-blur-md text-studio-text text-xs font-semibold shadow-lg">
            <span className="text-studio-accent">
              Stamp: {getMapKitItem(mapPlacement.kitId)?.name ?? mapPlacement.kitId} ({mapPlacement.rotationDeg} deg)
            </span>
            <button
              type="button"
              onClick={onRotatePlacement}
              className="px-2 py-0.5 rounded-md bg-studio-card text-[11px] hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out"
            >
              R +90
            </button>
            <button
              type="button"
              onClick={onCancelPlacement}
              className="px-2 py-0.5 rounded-md bg-studio-danger/20 text-studio-danger text-[11px]"
            >
              Esc
            </button>
          </div>
        )}

        {brush && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-studio-panel/90 border border-studio-success/45 backdrop-blur-md text-studio-success text-xs font-semibold shadow-lg">
            <IconTerrain className="w-4 h-4" />
            <span>Sculpt: {brush.tool.toUpperCase()}</span>
            <span className="text-studio-success/80 tabular-nums">r{brush.radius}</span>
          </div>
        )}

        {flyMode && (
          <div className="px-2.5 py-1 rounded-lg bg-studio-panel/85 border border-studio-border/50 backdrop-blur-md text-[11px] text-studio-muted shadow-md">
            WASD move - Q/E vertical - right-drag look
          </div>
        )}
      </div>
    </div>
  );
};
