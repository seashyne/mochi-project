// Viewport click-to-place surface raycaster, translucent 3D ghost preview,
// ground-drop seating, and Map Readiness analysis for Mochi Map Designer.

import * as THREE from 'three';
import { getMapKitItem } from './mapKitCatalog';
import { sampleTerrainWorld } from './terrainWaterAndPhysics';
import type { StudioEntry } from './studioInteraction';
import type { StudioObject, StudioVec3 } from './types';

export interface MapPlacementConfig {
  kitId: string;
  gridSnap: number;
  rotationDeg: number;
}

export interface MapReadinessReport {
  hasSpawn: boolean;
  hasGround: boolean;
  hasLighting: boolean;
  objectCount: number;
  spawnCount: number;
  lightCount: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playable: boolean;
  warnings: string[];
}

const GHOST_NAME = '__mochi_map_placement_ghost';
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function snapCoord(value: number, step: number): number {
  if (step <= 0) return Number(value.toFixed(2));
  return Number((Math.round(value / step) * step).toFixed(2));
}

/** Raycasts into existing scene meshes (Terrain/Platforms/Parts) or falls back to y=0 plane. */
export function raycastMapSurface(
  camera: THREE.Camera | null,
  entries: Map<string, StudioEntry>,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  gridSnap = 1
): StudioVec3 | null {
  if (!camera) return null;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);

  const targets: THREE.Object3D[] = [];
  for (const entry of entries.values()) {
    if ((entry.data.serviceId ?? 'workspace') !== 'workspace') continue;
    if (entry.data.type === 'light' || entry.data.type === 'particle' || entry.data.type === 'sound') continue;
    targets.push(entry.mesh);
  }

  const hits = raycaster.intersectObjects(targets, true).filter(
    (h) => h.object.name !== GHOST_NAME && !h.object.userData?.studioHelper
  );
  if (hits.length > 0) {
    const p = hits[0].point;
    return {
      x: snapCoord(p.x, gridSnap),
      y: Number(Math.max(0, p.y).toFixed(2)),
      z: snapCoord(p.z, gridSnap)
    };
  }

  const planePoint = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(GROUND_PLANE, planePoint)) {
    return {
      x: snapCoord(planePoint.x, gridSnap),
      y: 0,
      z: snapCoord(planePoint.z, gridSnap)
    };
  }
  return null;
}

function disposeGhostObject(scene: THREE.Scene, obj: THREE.Object3D): void {
  scene.remove(obj);
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
  });
}

/** Displays or hides a live translucent 3D footprint ghost where the next map piece will stamp. */
export function updateMapPlacementGhost(
  scene: THREE.Scene | null,
  point: StudioVec3 | null,
  config: MapPlacementConfig | null
): void {
  if (!scene) return;
  const existing = scene.getObjectByName(GHOST_NAME);
  if (!point || !config) {
    if (existing) disposeGhostObject(scene, existing);
    return;
  }

  const item = getMapKitItem(config.kitId);
  if (!item) return;

  let ghost = existing as THREE.Group | undefined;
  if (!ghost || ghost.userData.kitId !== item.id) {
    if (existing) disposeGhostObject(scene, existing);
    ghost = new THREE.Group();
    ghost.name = GHOST_NAME;
    ghost.userData = { kitId: item.id, studioHelper: true };

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(item.footprint.x, item.footprint.y, item.footprint.z),
      new THREE.MeshBasicMaterial({ color: item.previewColor, transparent: true, opacity: 0.32, depthWrite: false })
    );
    box.position.y = item.footprint.y * 0.5;
    ghost.add(box);

    const wire = new THREE.Mesh(
      new THREE.BoxGeometry(item.footprint.x + 0.04, item.footprint.y + 0.04, item.footprint.z + 0.04),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true })
    );
    wire.position.y = item.footprint.y * 0.5;
    ghost.add(wire);
    scene.add(ghost);
  }

  ghost.position.set(point.x, point.y, point.z);
  ghost.rotation.set(0, (config.rotationDeg * Math.PI) / 180, 0);
}

/** Computes the exact ground Y height below an object (checking Terrain and underlying platforms). */
export function computeGroundDropY(target: StudioObject, allObjects: StudioObject[]): number {
  let surfaceY = 0;
  for (const obj of allObjects) {
    if (obj.id === target.id || obj.parentId === target.id) continue;
    if (obj.type === 'terrain' && obj.terrain) {
      const sample = sampleTerrainWorld(obj, target.position.x, target.position.z);
      if (sample.inBounds && sample.groundY > surfaceY) surfaceY = sample.groundY;
      continue;
    }
    if (obj.type === 'platform' || obj.type === 'block') {
      const hx = Math.abs(obj.scale.x) * 0.5;
      const hz = Math.abs(obj.scale.z) * 0.5;
      if (
        Math.abs(target.position.x - obj.position.x) <= hx &&
        Math.abs(target.position.z - obj.position.z) <= hz
      ) {
        const topY = obj.position.y + Math.abs(obj.scale.y) * 0.5;
        if (topY <= target.position.y + 0.5 && topY > surfaceY) surfaceY = topY;
      }
    }
  }
  const halfHeight = target.type === 'model' || target.type === 'agent' ? 0 : Math.abs(target.scale.y) * 0.5;
  return Number((surfaceY + halfHeight).toFixed(2));
}

/** Evaluates map layout footprint and playability readiness for the Map Designer panel. */
export function evaluateMapReadiness(objects: StudioObject[]): MapReadinessReport {
  let spawnCount = 0;
  let lightCount = 0;
  let hasGround = false;
  let minX = -32;
  let maxX = 32;
  let minZ = -32;
  let maxZ = 32;

  for (const obj of objects) {
    if ((obj.serviceId ?? 'workspace') !== 'workspace') continue;
    if (obj.type === 'spawn') spawnCount += 1;
    if (obj.type === 'light') lightCount += 1;
    if (obj.type === 'terrain' || obj.type === 'platform' || obj.type === 'block') hasGround = true;

    const halfX = obj.type === 'terrain' && obj.terrain
      ? (obj.terrain.width * obj.terrain.cellSize) * 0.5
      : Math.abs(obj.scale.x) * 0.5;
    const halfZ = obj.type === 'terrain' && obj.terrain
      ? (obj.terrain.depth * obj.terrain.cellSize) * 0.5
      : Math.abs(obj.scale.z) * 0.5;
    minX = Math.min(minX, obj.position.x - halfX);
    maxX = Math.max(maxX, obj.position.x + halfX);
    minZ = Math.min(minZ, obj.position.z - halfZ);
    maxZ = Math.max(maxZ, obj.position.z + halfZ);
  }

  const warnings: string[] = [];
  if (spawnCount === 0) warnings.push('Add a Spawn Pad so players have a start point');
  if (!hasGround) warnings.push('Add Terrain or a Floor Slab so players do not fall');

  return {
    hasSpawn: spawnCount > 0,
    hasGround,
    hasLighting: lightCount > 0,
    objectCount: objects.length,
    spawnCount,
    lightCount,
    bounds: { minX, maxX, minZ, maxZ },
    playable: spawnCount > 0 && hasGround,
    warnings
  };
}
