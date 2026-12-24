import { tickModelAnimations } from '../assets/modelPlayback';
// Live Studio-viewport FX coordinator: multi-chunk terrain streaming around the
// editor camera, live 3D particle previews, ground grid sync, and dynamic light flicker.

import * as THREE from 'three';
import { normalizeParticle } from './advancedTypes';
import { animateSceneLights } from './lightTypes';
import { ParticleEmitter } from './particleSystem';
import { TerrainChunkStreamer } from '../terrain/streaming/chunks';
import type { TerrainStreamingStats } from '../terrain/streaming/config';
import { buildObjectMesh } from './studioMeshBuilder';
import type { StudioCameraRig } from './studioCameraRig';
import type { StudioObject } from './types';
import { createStudioGroundGrid, updateStudioGroundGrid } from './studioGroundGrid';

export interface StudioViewportPrefsInput {
  showGrid?: boolean;
  shadowsEnabled?: boolean;
  cameraFov?: number;
  orbitSensitivity?: number;
  flySpeed?: number;
  invertOrbitY?: boolean;
}

/** Applies live Studio user preferences to the grid, camera, shadows, and rig. */
export function applyViewportPreferences(
  scene: THREE.Scene | null,
  camera: THREE.PerspectiveCamera | null,
  renderer: THREE.WebGLRenderer | null,
  cameraRig: StudioCameraRig | null,
  prefs: StudioViewportPrefsInput
): void {
  if (scene && typeof prefs.showGrid === 'boolean') {
    const grid = scene.getObjectByName('StudioGroundGrid');
    if (grid) grid.visible = prefs.showGrid;
  }
  if (renderer?.shadowMap && typeof prefs.shadowsEnabled === 'boolean') {
    renderer.shadowMap.enabled = prefs.shadowsEnabled;
  }
  if (camera && typeof prefs.cameraFov === 'number' && Number.isFinite(prefs.cameraFov)) {
    const nextFov = Math.max(45, Math.min(90, prefs.cameraFov));
    if (camera.fov !== nextFov) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }
  cameraRig?.setPreferences(prefs);
}

/** Replaces an object's Three.js mesh in-place when light, rig, grip, or terrain streaming mode changes. */
export function replaceSceneObjectMesh(
  scene: THREE.Scene,
  entry: { data: StudioObject; mesh: THREE.Object3D },
  updates: Partial<StudioObject>
): boolean {
  const needsRebuild = Boolean(
    updates.type || updates.material !== undefined || updates.materialTexture !== undefined ||
    updates.textureUrl !== undefined || updates.normalTextureUrl !== undefined ||
    updates.roughnessTextureUrl !== undefined || updates.metalnessTextureUrl !== undefined ||
    updates.aoTextureUrl !== undefined || updates.reflectance !== undefined || updates.csgMesh !== undefined ||
    updates.light || updates.rig || updates.gripOffset || updates.gripRotation ||
    (updates.terrain && Boolean(updates.terrain.streaming?.enabled) !== (entry.mesh instanceof THREE.Group))
  );
  if (!needsRebuild) return false;
  scene.remove(entry.mesh);
  const nextMesh = buildObjectMesh(entry.data);
  nextMesh.position.set(entry.data.position.x, entry.data.position.y, entry.data.position.z);
  nextMesh.rotation.set(entry.data.rotation.x, entry.data.rotation.y, entry.data.rotation.z);
  nextMesh.scale.set(entry.data.scale.x, entry.data.scale.y, entry.data.scale.z);
  nextMesh.userData = { id: entry.data.id };
  scene.add(nextMesh);
  entry.mesh = nextMesh;
  return true;
}

export class StudioSceneFxManager {
  private readonly emitters = new Map<string, ParticleEmitter>();
  private readonly streamers = new Map<string, TerrainChunkStreamer>();
  private elapsed = 0;

  syncObject(obj: StudioObject, scene: THREE.Scene): void {
    this.removeObject(obj.id);
    const inWorkspace = (obj.serviceId ?? 'workspace') === 'workspace';
    if (!inWorkspace) return;

    if (obj.type === 'particle') {
      const def = normalizeParticle(obj.particle);
      this.emitters.set(obj.id, new ParticleEmitter(obj, def, scene));
    }
    if (obj.type === 'terrain' && obj.terrain?.streaming?.enabled) {
      const streamer = new TerrainChunkStreamer(obj, scene, null);
      streamer.update(obj.position.x, obj.position.z, 9);
      this.streamers.set(obj.id, streamer);
    }
  }

  removeObject(id: string): void {
    const emitter = this.emitters.get(id);
    if (emitter) {
      emitter.dispose();
      this.emitters.delete(id);
    }
    const streamer = this.streamers.get(id);
    if (streamer) {
      streamer.dispose();
      this.streamers.delete(id);
    }
  }

  update(dt: number, scene: THREE.Scene, camera: THREE.Camera | null): void {
    const step = Math.min(Math.max(dt, 0), 0.08);
    this.elapsed += step;
    tickModelAnimations(scene, step);
    for (const emitter of this.emitters.values()) {
      emitter.update(step);
    }
    animateSceneLights(scene, this.elapsed);
    updateStudioGroundGrid(scene, camera);
    if (camera && this.streamers.size > 0) {
      const focus = camera.position;
      for (const streamer of this.streamers.values()) {
        streamer.update(focus.x, focus.z, 2);
      }
    }
  }

  getStreamingStats(objectId?: string): TerrainStreamingStats | null {
    const streamer = objectId
      ? this.streamers.get(objectId)
      : this.streamers.values().next().value;
    return streamer ? streamer.getStats() : null;
  }

  get emitterCount(): number {
    return this.emitters.size;
  }

  get streamerCount(): number {
    return this.streamers.size;
  }

  clear(): void {
    for (const emitter of this.emitters.values()) emitter.dispose();
    for (const streamer of this.streamers.values()) streamer.dispose();
    this.emitters.clear();
    this.streamers.clear();
  }
}

export function addFallbackRigAndGrid(scene: THREE.Scene): void {
  const amb = Object.assign(new THREE.AmbientLight(0x283244, 1.8), { name: 'StudioFallbackAmbient' });
  const dir = Object.assign(new THREE.DirectionalLight(0xf8fafc, 2.3), { name: 'StudioFallbackSun' });
  dir.position.set(15, 25, 15);
  const grid = createStudioGroundGrid();
  scene.add(amb, dir, grid);
}
