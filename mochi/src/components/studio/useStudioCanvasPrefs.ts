// Syncs persistent StudioPreferences into the live StudioScene engine and
// viewport snap configuration whenever preferences update.

import { useEffect } from 'react';
import type { StudioScene } from '../../engine/studio/studioScene';
import type { GizmoSnapConfig } from '../../engine/studio/transformGizmo';
import { useStudioPreferences } from '../../store/useStudioPreferences';

export function useStudioCanvasPrefs(
  sceneEngine: StudioScene,
  setSnapConfig: React.Dispatch<React.SetStateAction<GizmoSnapConfig>>
): { showViewportHud: boolean } {
  const showGrid = useStudioPreferences((s) => s.showGrid);
  const shadowsEnabled = useStudioPreferences((s) => s.shadowsEnabled);
  const cameraFov = useStudioPreferences((s) => s.cameraFov);
  const orbitSensitivity = useStudioPreferences((s) => s.orbitSensitivity);
  const flySpeed = useStudioPreferences((s) => s.flySpeed);
  const invertOrbitY = useStudioPreferences((s) => s.invertOrbitY);
  const showViewportHud = useStudioPreferences((s) => s.showViewportHud);
  const defaultGridSnap = useStudioPreferences((s) => s.defaultGridSnap);
  const defaultRotationSnap = useStudioPreferences((s) => s.defaultRotationSnap);
  const defaultScaleSnap = useStudioPreferences((s) => s.defaultScaleSnap);

  useEffect(() => {
    sceneEngine.applyPreferences?.({
      showGrid,
      shadowsEnabled,
      cameraFov,
      orbitSensitivity,
      flySpeed,
      invertOrbitY
    });
  }, [sceneEngine, showGrid, shadowsEnabled, cameraFov, orbitSensitivity, flySpeed, invertOrbitY]);

  useEffect(() => {
    setSnapConfig({
      translation: defaultGridSnap,
      rotationDegrees: defaultRotationSnap,
      scale: defaultScaleSnap
    });
  }, [defaultGridSnap, defaultRotationSnap, defaultScaleSnap, setSnapConfig]);

  return { showViewportHud };
}
