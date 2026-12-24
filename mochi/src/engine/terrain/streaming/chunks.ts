// Open-world multi-chunk terrain streaming engine with seamless world-space
// procedural biomes, 2-tier LOD decimation, animated water, and dynamic physics bodies.
// Uses Rayon multi-core native Rust batches on Desktop Tauri and in-process Rust WASM on Web.

import * as THREE from 'three';
import { isTauri } from '@/native/tauriBridge';
import type { PhysicsWorld } from '../../physics';
import type { TerrainData } from '../types';
import { buildTerrainBodies } from '../collision/bodies';
import { buildTerrainGeometry, buildTerrainGeometryAsync, createTerrainMaterial } from '../meshing/geometry';
import {
  evaluateWorldCell,
  generateStreamChunkData,
  generateStreamChunksBatchAsync
} from './noise';
import {
  normalizeTerrainStreaming,
  type TerrainStreamingConfig,
  type TerrainStreamingStats
} from './config';
import { sampleTerrainWorld, type TerrainWorldSample } from '../collision/sample';
import { syncTerrainWaterSurface } from '../water/surface';
import type { StudioObject } from '../../studio/types';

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

interface PendingChunkSpec {
  key: string;
  cx: number;
  cz: number;
  lodStep: 1 | 2;
  withPhysics: boolean;
}

export class TerrainChunkStreamer {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<string, LoadedChunk>();
  private readonly pendingKeys = new Set<string>();
  private readonly material = createTerrainMaterial();
  private config: TerrainStreamingConfig;
  private centerChunk: [number, number] = [0, 0];
  private disposed = false;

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

  private planFrame(
    focusX: number,
    focusZ: number,
    maxCreatesPerFrame: number
  ): { toCreate: PendingChunkSpec[]; keepKeys: Set<string>; centerCx: number; centerCz: number } {
    const span = this.chunkWorldSpan;
    const centerCx = Math.floor((focusX - this.sourceObj.position.x) / span);
    const centerCz = Math.floor((focusZ - this.sourceObj.position.z) / span);
    this.centerChunk = [centerCx, centerCz];

    const r = this.config.loadRadius;
    const wanted: Array<{ cx: number; cz: number; dist: number; lodStep: 1 | 2 }> = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dz));
        wanted.push({ cx: centerCx + dx, cz: centerCz + dz, dist, lodStep: dist > this.config.lodDistance ? 2 : 1 });
      }
    }
    wanted.sort((a, b) => a.dist - b.dist);

    wanted.length = Math.min(wanted.length,this.config.maxActiveChunks);
    const keepKeys = new Set<string>();
    const toCreate: PendingChunkSpec[] = [];
    for (const item of wanted) {
      const key = `${item.cx},${item.cz}`;
      keepKeys.add(key);
      const existing = this.chunks.get(key);
      if (existing && existing.lodStep === item.lodStep && (!this.physics || (item.dist<=1) === !!existing.bodyIds.length)) continue;
      if (this.pendingKeys.has(key) || toCreate.length >= maxCreatesPerFrame) continue;
      toCreate.push({ key, cx: item.cx, cz: item.cz, lodStep: item.lodStep, withPhysics: item.dist <= 1 });
    }
    return { toCreate, keepKeys, centerCx, centerCz };
  }

  private evictOutOfRange(keepKeys: Set<string>, centerCx: number, centerCz: number): void {
    const r = this.config.loadRadius;
    for (const [key, chunk] of this.chunks) {
      if (keepKeys.has(key)) continue;
      const dist = Math.max(Math.abs(chunk.cx - centerCx), Math.abs(chunk.cz - centerCz));
      if (dist > r + 1 || this.chunks.size > this.config.maxActiveChunks) {
        this.evictChunk(key);
      }
    }
  }

  /**
   * Streams chunks around world (focusX, focusZ). On Desktop Tauri, automatically dispatches
   * missing chunks in a parallel Rayon native Rust batch; on Web, runs in-process Rust WASM.
   */
  update(focusX: number, focusZ: number, maxCreatesPerFrame = 3): TerrainStreamingStats {
    if (this.disposed) return this.getStats();
    const { toCreate, keepKeys, centerCx, centerCz } = this.planFrame(focusX, focusZ, maxCreatesPerFrame);

    if (toCreate.length > 0) {
      if (isTauri()) {
        void this.dispatchNativeBatch(toCreate);
      } else {
        for (const spec of toCreate) {
          if (this.chunks.has(spec.key)) this.evictChunk(spec.key);
          this.createChunkSync(spec);
        }
      }
    }

    this.evictOutOfRange(keepKeys, centerCx, centerCz);
    return this.getStats();
  }

  /** Explicit async streaming pass backed by Rayon multi-core native Rust on Desktop and WASM on Web. */
  async updateAsync(focusX: number, focusZ: number, maxCreatesPerFrame = 8): Promise<TerrainStreamingStats> {
    if (this.disposed) return this.getStats();
    const { toCreate, keepKeys, centerCx, centerCz } = this.planFrame(focusX, focusZ, maxCreatesPerFrame);
    if (toCreate.length > 0) {
      await this.dispatchNativeBatch(toCreate);
    }
    this.evictOutOfRange(keepKeys, centerCx, centerCz);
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
    this.disposed = true;
    this.pendingKeys.clear();
    for (const key of Array.from(this.chunks.keys())) this.evictChunk(key);
    this.group.removeFromParent();
    this.material.dispose();
  }

  private async dispatchNativeBatch(specs: PendingChunkSpec[]): Promise<void> {
    const terrain = this.sourceObj.terrain!;
    const waterLevel = terrain.waterLevel ?? 0;
    for (const s of specs) this.pendingKeys.add(s.key);
    try {
      const batch = await generateStreamChunksBatchAsync(
        this.config,
        specs.map((s) => ({ cx: s.cx, cz: s.cz, lodStep: s.lodStep })),
        terrain.cellSize,
        terrain.voxelHeight,
        waterLevel
      );
      if (this.disposed) return;
      batch.forEach(d => this.decorate(d));
      const geometries = await Promise.all(
        batch.map((data) => buildTerrainGeometryAsync(data, { greedy: true, chunkBoundary: true }))
      );
      if (this.disposed) {
        geometries.forEach((g) => g.dispose());
        return;
      }
      for (let i = 0; i < specs.length; i++) {
        const spec = specs[i];
        const dist = Math.max(Math.abs(spec.cx - this.centerChunk[0]), Math.abs(spec.cz - this.centerChunk[1]));
        if (dist > this.config.loadRadius + 1) {
          geometries[i].dispose();
          continue;
        }
        if (this.chunks.has(spec.key)) this.evictChunk(spec.key);
        this.mountChunk(spec, batch[i], geometries[i]);
      }
    } finally {
      for (const s of specs) this.pendingKeys.delete(s.key);
    }
  }

  private createChunkSync(spec: PendingChunkSpec): void {
    const terrain = this.sourceObj.terrain!;
    const data = generateStreamChunkData(
      this.config, spec.cx, spec.cz, terrain.cellSize, terrain.voxelHeight, terrain.waterLevel ?? 0, spec.lodStep
    );
    this.decorate(data);
    const geometry = buildTerrainGeometry(data, { greedy: true, chunkBoundary: true });
    this.mountChunk(spec, data, geometry);
  }

  private decorate(data: TerrainData) {
    const {smooth,palette,textures,waterTint,waterWaveSpeed,waterWaveHeight,waterGloss,waterOpacity} = this.sourceObj.terrain!;
    Object.assign(data,{smooth,palette,textures,waterTint,waterWaveSpeed,waterWaveHeight,waterGloss,waterOpacity});
  }

  private mountChunk(spec: PendingChunkSpec, data: TerrainData, geometry: THREE.BufferGeometry): void {
    const mesh = new THREE.Mesh(geometry, this.material);
    const span = this.chunkWorldSpan;
    const worldX = this.sourceObj.position.x + (spec.cx + 0.5) * span;
    const worldZ = this.sourceObj.position.z + (spec.cz + 0.5) * span;
    mesh.position.set(worldX, this.sourceObj.position.y, worldZ);
    mesh.receiveShadow = true;
    mesh.userData = { id: this.sourceObj.id, chunkKey: spec.key, lodStep: spec.lodStep };
    syncTerrainWaterSurface(mesh, data);
    this.group.add(mesh);

    const proxyObj: StudioObject = {
      ...this.sourceObj,
      id: `${this.sourceObj.id}_c_${spec.cx}_${spec.cz}`,
      position: { x: worldX, y: this.sourceObj.position.y, z: worldZ },
      scale: { x:1, y:1, z:1 }, rotation: { x:0, y:0, z:0 }, terrain: data
    };

    const bodyIds: string[] = [];
    if (this.physics && spec.withPhysics) {
      for (const body of buildTerrainBodies(proxyObj)) {
        if (this.physics.getBody(body.id)) continue;
        this.physics.addBody(body);
        bodyIds.push(body.id);
      }
    }

    this.chunks.set(spec.key, {
      key: spec.key, cx: spec.cx, cz: spec.cz, lodStep: spec.lodStep, mesh, data, proxyObj, bodyIds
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
