// Camera framing helpers: fit the viewport to a set of scene objects.
//
// Pure THREE maths on a camera rig, so the scene engine stays a thin caller and
// the framing rules are testable without a renderer.

import * as THREE from 'three';
import type { StudioCameraRig } from './studioCameraRig';
import type { StudioObject } from './types';

const CONTAINER_ONLY_TYPES = new Set([
  'folder',
  'script',
  'local_script',
  'module_script',
  'remote_event',
  'remote_function',
  'bindable_event',
  'proximity_prompt',
  'billboard_gui',
  'surface_gui',
  'highlight'
]);

/**
 * Frames the bounding box of `meshes` and returns true when something was
 * framed. Empty input leaves the camera untouched.
 */
export function frameObjects(rig: StudioCameraRig, meshes: Iterable<THREE.Object3D>): boolean {
  const box = new THREE.Box3();
  for (const mesh of meshes) box.expandByObject(mesh);
  if (box.isEmpty()) return false;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  rig.focus(center, Math.max(6, size.length() * 1.2));
  return true;
}

/**
 * Collects meshes for `selectedIds` (walking `parentId` descendants with cycle guard
 * so `model` / `folder` containers resolve to their child geometry).
 */
export function collectFramingMeshes(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  selectedIds: string[]
): THREE.Object3D[] {
  if (selectedIds.length === 0) return [];
  const childrenByParent = new Map<string, string[]>();
  for (const [id, entry] of entries) {
    const pid = entry.data.parentId;
    if (!pid) continue;
    const list = childrenByParent.get(pid);
    if (list) list.push(id);
    else childrenByParent.set(pid, [id]);
  }

  const visited = new Set<string>();
  const queue: string[] = [...selectedIds];
  const meshes: THREE.Object3D[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const entry = entries.get(id);
    if (entry) {
      if (!CONTAINER_ONLY_TYPES.has(entry.data.type)) {
        meshes.push(entry.mesh);
      }
    }
    const kids = childrenByParent.get(id);
    if (kids) {
      for (const kid of kids) {
        if (!visited.has(kid)) queue.push(kid);
      }
    }
  }
  return meshes;
}

/**
 * Collects all visible Workspace geometry meshes as fallback when selection is empty
 * or contains no geometric bounds.
 */
export function collectWorkspaceFramingMeshes(
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>
): THREE.Object3D[] {
  const meshes: THREE.Object3D[] = [];
  for (const entry of entries.values()) {
    const inWorkspace = (entry.data.serviceId ?? 'workspace') === 'workspace';
    if (!inWorkspace || entry.data.visible === false) continue;
    if (CONTAINER_ONLY_TYPES.has(entry.data.type)) continue;
    meshes.push(entry.mesh);
  }
  return meshes;
}

/**
 * Frames the active selection (including `model`/`folder` descendants), falling back
 * to visible Workspace geometry when nothing is selected or selected items lack bounds.
 */
export function frameSelectionOrWorkspace(
  rig: StudioCameraRig,
  entries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  selectedIds: string[]
): boolean {
  if (selectedIds.length > 0) {
    const selectedMeshes = collectFramingMeshes(entries, selectedIds);
    if (frameObjects(rig, selectedMeshes)) return true;
  }
  return frameObjects(rig, collectWorkspaceFramingMeshes(entries));
}
