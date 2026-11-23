// Open-world multi-chunk terrain streaming engine with seamless world-space
// procedural biomes, 2-tier LOD decimation, animated water, and dynamic physics bodies.

import * as THREE from 'three';
import type { PhysicsWorld } from '../physics';
import type { TerrainData } from './advancedTypes';
import { buildTerrainGeometry, createTerrainMaterial } from './terrainMesh';
import { buildTerrainBodies } from './terrainBodies';
import { sampleTerrainWorld, syncTerrainWaterSurface, type TerrainWorldSample } from './terrainWaterAndPhysics';
import {
  normalizeTerrainStreaming,
  type TerrainStreamingConfig,
  type TerrainStreamingStats
} from './terrainStreamingTypes';
import { evaluateWorldCell, generateStreamChunkData } from './terrainStreamingNoise';
import type { StudioObject } from './types';

export { evaluateWorldCell, generateStreamChunkData };

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  lodStep: 1 | 2;
  mesh: THREE.Mesh;
  data: TerrainData;
  proxyObj: StudioObject;
  bodyIds: string[];
}

export class TerrainChunkStreamer {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<string, LoadedChunk>();
  private readonly material = createTerrainMaterial();
  private config: TerrainStreamingConfig;
  private centerChunk: [number, number] = [0, 0];

  constructor(
    private readonly sourceObj: StudioObject,
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld | null = null
  ) {
    this.config = normalizeTerrainStreaming(sourceObj.terrain?.streaming);
    this.group.name = `terrain_stream_${sourceObj.id}`;
    this.scene.add(this.group);
  }

  get chunkWorldSpan(): number {
    return this.config.chunkSize * (this.sourceObj.terrain?.cellSize ?? 2);
  }

  /** Streams chunks around world (focusX, focusZ) with per-frame creation budget. */
  update(focusX: number, focusZ: number, maxCreatesPerFrame = 3): TerrainStreamingStats {
    const span = this.chunkWorldSpan;
    const ox = this.sourceObj.position.x;
    const oz = this.sourceObj.position.z;
    const centerCx = Math.floor((focusX - ox) / span);
    const centerCz = Math.floor((focusZ - oz) / span);
    this.centerChunk = [centerCx, centerCz];

    const r = this.config.loadRadius;
    const wanted: Array<{ cx: number; cz: number; dist: number; lodStep: 1 | 2 }> = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dz));
        const lodStep: 1 | 2 = dist > this.config.lodDistance ? 2 : 1;
        wanted.push({ cx: centerCx + dx, cz: centerCz + dz, dist, lodStep });
      }
    }
    wanted.sort((a, b) => a.dist - b.dist);

    const keepKeys = new Set<string>();
    let created = 0;
    for (const item of wanted) {
      const key = `${item.cx},${item.cz}`;
      keepKeys.add(key);
      const existing = this.chunks.get(key);
      if (existing && existing.lodStep === item.lodStep) continue;
      if (created >= maxCreatesPerFrame) continue;
      if (existing) this.evictChunk(key);
      this.createChunk(item.cx, item.cz, item.lodStep, item.dist <= 1);
      created += 1;
    }

    // Evict distant chunks beyond hysteresis ring (loadRadius + 1)
    for (const [key, chunk] of this.chunks) {
      if (keepKeys.has(key)) continue;
      const dist = Math.max(Math.abs(chunk.cx - centerCx), Math.abs(chunk.cz - centerCz));
      if (dist > r + 1 || this.chunks.size > this.config.maxActiveChunks) {
        this.evictChunk(key);
      }
    }

    return this.getStats();
  }

  /** Samples ground height, water depth, and surface material across streamed chunks. */
  sampleAt(worldX: number, worldY: number, worldZ: number): TerrainWorldSample | null {
    const span = this.chunkWorldSpan;
    const cx = Math.floor((worldX - this.sourceObj.position.x) / span);
    const cz = Math.floor((worldZ - this.sourceObj.position.z) / span);
    const chunk = this.chunks.get(`${cx},${cz}`);
    if (!chunk) return null;
    const sample = sampleTerrainWorld(chunk.proxyObj, worldX, worldZ, worldY);
    return sample.inBounds ? sample : null;
  }

  getStats(): TerrainStreamingStats {
    let nearChunks = 0;
    let lodChunks = 0;
    let activePhysicsBodies = 0;
    for (const chunk of this.chunks.values()) {
      if (chunk.lodStep === 1) nearChunks += 1;
      else lodChunks += 1;
      activePhysicsBodies += chunk.bodyIds.length;
    }
    return {
      loadedChunks: this.chunks.size,
      nearChunks,
      lodChunks,
      activePhysicsBodies,
      centerChunk: [...this.centerChunk] as [number, number]
    };
  }

  dispose(): void {
    for (const key of Array.from(this.chunks.keys())) this.evictChunk(key);
    this.group.removeFromParent();
    this.material.dispose();
  }

  private createChunk(cx: number, cz: number, lodStep: 1 | 2, withPhysics: boolean): void {
    const terrain = this.sourceObj.terrain!;
    const waterLevel = terrain.waterLevel ?? 0;
    const data = generateStreamChunkData(
      this.config, cx, cz, terrain.cellSize, terrain.voxelHeight, waterLevel, lodStep
    );
    const geometry = buildTerrainGeometry(data, { greedy: true });
    const mesh = new THREE.Mesh(geometry, this.material);
    const span = this.chunkWorldSpan;
    const worldX = this.sourceObj.position.x + (cx + 0.5) * span;
    const worldZ = this.sourceObj.position.z + (cz + 0.5) * span;
    mesh.position.set(worldX, this.sourceObj.position.y, worldZ);
    mesh.receiveShadow = true;
    mesh.userData = { id: this.sourceObj.id, chunkKey: `${cx},${cz}`, lodStep };
    syncTerrainWaterSurface(mesh, data);
    this.group.add(mesh);

    const proxyObj: StudioObject = {
      ...this.sourceObj,
      id: `${this.sourceObj.id}_c_${cx}_${cz}`,
      position: { x: worldX, y: this.sourceObj.position.y, z: worldZ },
      terrain: data
    };

    const bodyIds: string[] = [];
    if (this.physics && withPhysics) {
      for (const body of buildTerrainBodies(proxyObj)) {
        if (this.physics.getBody(body.id)) continue;
        this.physics.addBody(body);
        bodyIds.push(body.id);
      }
    }

    this.chunks.set(`${cx},${cz}`, {
      key: `${cx},${cz}`, cx, cz, lodStep, mesh, data, proxyObj, bodyIds
    });
  }

  private evictChunk(key: string): void {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    for (const id of chunk.bodyIds) this.physics?.removeBody(id);
    chunk.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (child !== chunk.mesh) {
          const mat = child.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      }
    });
    this.group.remove(chunk.mesh);
    this.chunks.delete(key);
  }
}
