// Distance-based visibility culling for heavy world objects such as imported
// models. Three.js already frustum-culls meshes; this skips whole subtrees that
// are too far away to matter on large maps.

import * as THREE from 'three';
import { MODEL_LOD_DECIMATE_DISTANCE, MODEL_LOD_PROXY_DISTANCE } from '../assets/lodThresholds';
import { cullAndLodBatch } from './wasmCulling';

export const DEFAULT_MODEL_CULL_DISTANCE = 300;
const WASM_BATCH_THRESHOLD = 32;

const targets = new Set<THREE.Object3D>();
const worldPosition = new THREE.Vector3();
let scratchList: THREE.Object3D[] = [];
let scratchSpheres = new Float32Array(0);
let scratchStatus = new Uint8Array(0);

export function registerCullTarget(
  object: THREE.Object3D,
  maxDistance = DEFAULT_MODEL_CULL_DISTANCE
): () => void {
  object.userData.cullDistance = maxDistance;
  targets.add(object);
  return () => {
    targets.delete(object);
  };
}

export function updateDistanceCulling(camera: THREE.Camera): number {
  let hidden = 0;
  if (targets.size >= WASM_BATCH_THRESHOLD) {
    scratchList.length = 0;
    for (const object of targets) {
      if (!object.parent) {
        targets.delete(object);
        continue;
      }
      scratchList.push(object);
    }
    const count = scratchList.length;
    if (count === 0) return 0;
    if (scratchSpheres.length < count * 5) {
      scratchSpheres = new Float32Array(count * 5);
      scratchStatus = new Uint8Array(count);
    }
    for (let i = 0; i < count; i += 1) {
      const object = scratchList[i];
      object.getWorldPosition(worldPosition);
      const maxDistance =
        typeof object.userData.cullDistance === 'number'
          ? object.userData.cullDistance
          : DEFAULT_MODEL_CULL_DISTANCE;
      const base = i * 5;
      scratchSpheres[base] = worldPosition.x;
      scratchSpheres[base + 1] = worldPosition.y;
      scratchSpheres[base + 2] = worldPosition.z;
      scratchSpheres[base + 3] = 0;
      scratchSpheres[base + 4] = maxDistance;
    }
    cullAndLodBatch(
      {
        spheres: scratchSpheres.subarray(0, count * 5),
        camX: camera.position.x,
        camY: camera.position.y,
        camZ: camera.position.z,
        lod0Dist: MODEL_LOD_DECIMATE_DISTANCE,
        lod1Dist: MODEL_LOD_PROXY_DISTANCE
      },
      scratchStatus
    );
    for (let i = 0; i < count; i += 1) {
      const object = scratchList[i];
      const visible = scratchStatus[i] !== 0;
      object.userData.distanceCulled = !visible;
      object.userData.lodTier = scratchStatus[i];
      object.visible =
        visible &&
        object.userData.authoredHidden !== true &&
        object.userData.occlusionCulled !== true;
      if (!object.visible) hidden += 1;
    }
    return hidden;
  }

  for (const object of targets) {
    if (!object.parent) {
      targets.delete(object);
      continue;
    }
    object.getWorldPosition(worldPosition);
    const maxDistance =
      typeof object.userData.cullDistance === 'number'
        ? object.userData.cullDistance
        : DEFAULT_MODEL_CULL_DISTANCE;
    const visible = worldPosition.distanceToSquared(camera.position) <= maxDistance * maxDistance;
    object.userData.distanceCulled = !visible;
    object.visible =
      visible &&
      object.userData.authoredHidden !== true &&
      object.userData.occlusionCulled !== true;
    if (!object.visible) hidden++;
  }
  return hidden;
}

export function clearCullTargets(): void {
  targets.clear();
}

export function getCullTargetCount(): number {
  return targets.size;
}
