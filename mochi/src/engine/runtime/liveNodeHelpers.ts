// Mesh color & disposal helpers extracted from LiveNode to keep liveNode.ts <= 300 lines.

import * as THREE from 'three';
import type { StudioObject } from '../studio/types';
import { applyMetricUvScale } from '../materials/metricUvScale';
import { refreshOcclusionTarget } from '../scene/occlusionCulling';

/** Re-applies derived mesh state after a transform change. */
export function syncLiveNodeMesh(mesh: THREE.Object3D, def: StudioObject): void {
  applyMetricUvScale(mesh, def);
  refreshOcclusionTarget(mesh);
}

export function applyLiveNodeColor(
  mesh: THREE.Object3D,
  def: StudioObject,
  color: string
): void {
  mesh.traverse((child) => {
    const target = child as THREE.Mesh;
    const material = target.material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    const apply = (mat: THREE.Material) => {
      const standard = mat as THREE.MeshStandardMaterial;
      if (!standard.color?.isColor) return;
      if (def.materialTexture && !def.textureUrl && standard.map != null) {
        standard.color.set(0xffffff);
      } else if (def.material === 'neon') {
        standard.color.set(color).multiplyScalar(0.25);
      } else {
        standard.color.set(color);
      }
      if (standard.emissive?.isColor && standard.emissiveIntensity > 0) {
        standard.emissive.set(color);
      }
    };
    if (Array.isArray(material)) material.forEach(apply);
    else apply(material);
  });
}

export function disposeLiveNodeMesh(mesh: THREE.Object3D): void {
  mesh.removeFromParent();
  mesh.traverse((child) => {
    const target = child as THREE.Mesh;
    target.geometry?.dispose?.();
    const material = target.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach((mat) => mat.dispose());
    else material?.dispose?.();
  });
}
