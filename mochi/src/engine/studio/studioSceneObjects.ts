import { setModelAnimation } from '../assets/modelPlayback';
// Scene graph object add/update/remove helpers extracted from StudioScene for SRP.

import * as THREE from 'three';
import type { StudioObject } from './types';
import { applyMeshAppearance, buildObjectMesh } from './studioMeshBuilder';
import { mountModel } from '../assets/modelLoader';
import { buildTerrainGeometry } from '../terrain/meshing/geometry';
import { syncTerrainWaterSurface } from '../terrain/water/surface';
import { replaceSceneObjectMesh, type StudioSceneFxManager } from './studioSceneFx';
import type { TransformGizmoController } from './transformGizmo';
import type { SelectionOverlay } from './selectionOverlay';

export function addSceneObjectEntry(
  scene: THREE.Scene,
  objectEntries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  fx: StudioSceneFxManager,
  obj: StudioObject
): void {
  const mesh = buildObjectMesh(obj);
  mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
  mesh.rotation.set(obj.rotation.x, obj.rotation.y, obj.rotation.z);
  mesh.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
  mesh.userData = { id: obj.id };
  applyMeshAppearance(mesh, obj);

  scene.add(mesh);
  objectEntries.set(obj.id, { data: obj, mesh });
  fx.syncObject(obj, scene);
  if (obj.type === 'model' && obj.assetUrl) mountModel(mesh, obj.assetUrl, { lod: false, animation: obj.modelAnimation });
}

export function updateSceneObjectEntry(
  scene: THREE.Scene,
  objectEntries: Map<string, { data: StudioObject; mesh: THREE.Object3D }>,
  fx: StudioSceneFxManager,
  gizmo: TransformGizmoController,
  overlay: SelectionOverlay,
  selectedIds: string[],
  id: string,
  updates: Partial<StudioObject>
): void {
  const entry = objectEntries.get(id);
  if (!entry) return;
  entry.data = { ...entry.data, ...updates };
  if (replaceSceneObjectMesh(scene, entry, updates)) {
    if (selectedIds[0] === id) gizmo.attach(entry.mesh);
  } else {
    if (updates.position) entry.mesh.position.set(entry.data.position.x, entry.data.position.y, entry.data.position.z);
    if (updates.scale) entry.mesh.scale.set(entry.data.scale.x, entry.data.scale.y, entry.data.scale.z);
    if (updates.rotation) entry.mesh.rotation.set(entry.data.rotation.x, entry.data.rotation.y, entry.data.rotation.z);
    if (updates.terrain && entry.mesh instanceof THREE.Mesh) {
      entry.mesh.geometry.dispose();
      entry.mesh.geometry = buildTerrainGeometry(updates.terrain);
      syncTerrainWaterSurface(entry.mesh, updates.terrain);
    }
  }
  if (updates.modelAnimation !== undefined) setModelAnimation(entry.mesh, entry.data.modelAnimation ?? null);
  applyMeshAppearance(entry.mesh, entry.data);
  if (updates.particle || updates.terrain || updates.position || updates.serviceId) fx.syncObject(entry.data, scene);
  if (selectedIds.includes(id)) overlay.update();
}
