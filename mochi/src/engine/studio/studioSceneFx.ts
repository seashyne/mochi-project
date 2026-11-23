// Live Studio-viewport FX coordinator: multi-chunk terrain streaming around the
// editor camera, live 3D particle previews, and dynamic light flicker animation.

import * as THREE from 'three';
import { normalizeParticle } from './advancedTypes';
import { animateSceneLights } from './lightTypes';
import { ParticleEmitter } from './particleSystem';
import { TerrainChunkStreamer } from './terrainStreaming';
import type { TerrainStreamingStats } from './terrainStreamingTypes';
import { buildObjectMesh } from './studioMeshBuilder';
import type { StudioObject } from './types';

/** Replaces an object's Three.js mesh in-place when light, rig, grip, or terrain streaming mode changes. */
export function replaceSceneObjectMesh(
  scene: THREE.Scene,
  entry: { data: StudioObject; mesh: THREE.Object3D },
  updates: Partial<StudioObject>
): boolean {
  const needsRebuild = Boolean(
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
    for (const emitter of this.emitters.values()) {
      emitter.update(step);
    }
    animateSceneLights(scene, this.elapsed);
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
