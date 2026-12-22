import * as THREE from 'three';
import type { StudioEntry } from './studioInteraction';
import type { TerrainBrush } from './advancedTypes';
import { clampRect } from './terrainRegions';
import { terrainOrigin, decodeTerrainGrid } from './terrainCodec';

const name = 'TerrainRegionPreview';

export function previewRegion(scene: THREE.Scene | null, entry?: StudioEntry, brush?: TerrainBrush | null) {
  if (!scene) return;
  let bounds = scene.getObjectByName(name) as THREE.LineSegments | undefined;
  const data = entry?.data.terrain;
  if (!brush?.mode || brush.mode === 'sea' || !data || !entry) {
    if (bounds) {
      scene.remove(bounds);
      bounds.geometry.dispose();
      for (const face of bounds.children) {
        if (face instanceof THREE.Mesh) { face.geometry.dispose(); face.material.dispose(); }
      }
      (bounds.material as THREE.Material).dispose();
    }
    return;
  }
  if (!bounds) {
    const cube = new THREE.BoxGeometry();
    bounds = new THREE.LineSegments(new THREE.EdgesGeometry(cube),
      new THREE.LineBasicMaterial({ color: 0x69c4ff, depthTest: false, depthWrite: false, transparent: true }));
    const face = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({
      color: 0x80d2ff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.095
    }));
    face.renderOrder = 14;
    bounds.add(face);
    bounds.renderOrder = 15;
    bounds.userData.studioHelper = true;
    bounds.name = name;
    bounds.matrixAutoUpdate = false;
    scene.add(bounds);
  }
  const { x, z, width, depth } = clampRect(data, brush.region);
  const origin = terrainOrigin(data);
  const grid = decodeTerrainGrid(data);
  const h = (1 + Math.max(data.waterLevel ?? 0, ...(grid?.heights ?? []))) * data.voxelHeight;
  const cell = data.cellSize;
  entry.mesh.updateWorldMatrix(true, false);
  bounds.matrix.makeScale(width * cell, h, depth * cell)
    .setPosition(origin.x + (x + width / 2) * cell, h / 2, origin.z + (z + depth / 2) * cell)
    .premultiply(entry.mesh.matrixWorld);
  bounds.matrixWorldNeedsUpdate = true;
}

/** Empty columns have no triangles. Intersect the active layer's local floor instead. */
export function pickTerrainFloor(camera: THREE.Camera, root: THREE.Object3D, canvas: HTMLCanvasElement, x: number, y: number) {
  const rect = canvas.getBoundingClientRect();
  if (!root.visible || !rect.width || !rect.height) return null;
  const caster = new THREE.Raycaster();
  caster.setFromCamera(new THREE.Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), camera);
  root.updateWorldMatrix(true, false);
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(root.matrixWorld);
  const point = caster.ray.intersectPlane(floor, new THREE.Vector3());
  return point ? { root, point } : null;
}
