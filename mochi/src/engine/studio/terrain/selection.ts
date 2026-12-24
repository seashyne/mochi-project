import * as THREE from 'three';
import type { StudioEntry } from '../studioInteraction';
import type { TerrainBrush } from '../../terrain/types';
import { clampRect } from '../../terrain/regions/bounds';
import { updateTerrainBrushCursor } from './cursor';
import { regionHandles } from './handles';
import { terrainOrigin, decodeTerrainGrid } from '../../terrain/data/codec';

const name = 'TerrainRegionPreview';

// Region and freehand tools never show both indicators at once.
export function syncTerrainOverlay(scene: THREE.Scene | null, entry: StudioEntry | undefined, brush: TerrainBrush | null) {
  previewRegion(scene, entry, brush);
  if (!brush || brush.mode) updateTerrainBrushCursor(scene, null, null);
}

export function previewRegion(scene: THREE.Scene | null, entry?: StudioEntry, brush?: TerrainBrush | null) {
  if (!scene) return;
  let bounds = scene.getObjectByName(name) as THREE.LineSegments | undefined;
  const data = entry?.data.terrain;
  if (!brush?.mode || !data || !entry) {
    regionHandles(scene)?.clear();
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
  const transform=brush.mode==='transform';
  const low=brush.bottom ?? 0;
  const high=brush.top ?? Math.min(32,Math.max(low+1,1+Math.max(data.waterLevel ?? 0,...(grid?.heights ?? []))));
  const mid=(low+high)/2;
  const cell=data.cellSize;
  const centre=new THREE.Vector3(origin.x+(x+width/2)*cell,
    (mid+(transform ? brush.heightOffset ?? 0 : 0))*data.voxelHeight,origin.z+(z+depth/2)*cell);
  const a=(transform && brush.angles ? brush.angles : [0,0,0]).map(THREE.MathUtils.degToRad);
  const scale=new THREE.Vector3(width*cell,(high-low)*data.voxelHeight*(transform ? brush.yScale ?? 1 : 1),depth*cell);
  entry.mesh.updateWorldMatrix(true,false);
  bounds.matrix.compose(centre,new THREE.Quaternion().setFromEuler(new THREE.Euler(a[0],a[1],a[2])),scale)
    .premultiply(entry.mesh.matrixWorld);
  regionHandles(scene)?.sync(entry.mesh,data,brush,centre,mid);
  bounds.matrixWorldNeedsUpdate = true;
}

/** Empty columns have no triangles. Intersect the active layer's local floor instead. */
export function pickTerrainFloor(camera: THREE.Camera, root: THREE.Object3D, canvas: HTMLCanvasElement, x: number, y: number, height = 0, pitch = 0) {
  const rect = canvas.getBoundingClientRect();
  if (!root.visible || !rect.width || !rect.height) return null;
  const caster = new THREE.Raycaster();
  caster.setFromCamera(new THREE.Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), camera);
  root.updateWorldMatrix(true, false);
  const floor = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(0,1,-Math.tan(pitch*Math.PI/180)).normalize(),new THREE.Vector3(0,height,0)).applyMatrix4(root.matrixWorld);
  const point = caster.ray.intersectPlane(floor, new THREE.Vector3());
  return point ? { root, point } : null;
}
