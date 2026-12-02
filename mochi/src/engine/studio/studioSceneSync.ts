// Synchronizes 6-face resize handles and TransformControls visibility across
// single parts, locked objects, Model groups, and multi-selections.

import * as THREE from 'three';
import type { StudioObject } from './types';
import type { TransformGizmoController } from './transformGizmo';
import type { FaceResizeHandlesController } from './faceResizeHandles';
import { collectResizableTargets, computeGroupResizeFrame } from './faceResizeGroupMath';

export function syncSceneFaceHandles(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  selectedIds: string[],
  gizmo: TransformGizmoController,
  faceHandles: FaceResizeHandlesController,
  camera: THREE.Camera | null
): void {
  const hasUnlockedSelection = selectedIds.some((id) => {
    const data = entries.get(id)?.data;
    return Boolean(data && !data.locked);
  });

  if (gizmo.getMode() !== 'scale' || selectedIds.length === 0) {
    faceHandles.sync(null, false, camera);
    gizmo.setVisible(hasUnlockedSelection);
    return;
  }

  const { targets, primary } = collectResizableTargets(entries, selectedIds);
  if (targets.length === 0) {
    faceHandles.sync(null, false, camera);
    gizmo.setVisible(false);
    return;
  }

  if (
    selectedIds.length === 1 &&
    targets.length === 1 &&
    !targets[0].isContainer &&
    targets[0].data.type !== 'model'
  ) {
    const entry = entries.get(targets[0].data.id);
    faceHandles.sync(
      { target: targets[0].data, mesh: entry?.mesh ?? null },
      true,
      camera
    );
    gizmo.setVisible(false);
    return;
  }

  const frame = computeGroupResizeFrame(targets, primary, selectedIds.length);
  if (!frame) {
    faceHandles.sync(null, false, camera);
    gizmo.setVisible(false);
    return;
  }

  faceHandles.sync(
    { target: null, group: { targets, frame } },
    true,
    camera
  );
  gizmo.setVisible(false);
}
