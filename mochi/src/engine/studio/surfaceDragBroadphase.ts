// Persistent zero-byte-overhead WASM broadphase accelerator for Studio Surface Drag Collisions.
// Reuses existing `bp_create` / `bp_sync_all` / `bp_update_dirty` / `bp_pairs` exports in
// `mochi_physics_wasm.wasm` so dragging parts across 1,000+ object scenes stays O(1) per frame.

import { getWasmKernel } from '../physics/wasmPhysics';
import { FLAG_CAN_QUERY, FLAG_DYNAMIC, U32_MAX } from '../physics/wasmBroadphase.helpers';
import type { StudioObject, StudioVec3 } from './types';
import { computeOrientedWorldAabbHalfExtents } from './obbCollision';

export const WASM_DRAG_COLLISION_THRESHOLD = 64;

const cleanupRegistry =
  typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<number>((handle) => {
        getWasmKernel()?.bp_destroy(handle);
      })
    : null;

function writeObjAabb(
  out: Float32Array,
  offset: number,
  pos: StudioVec3,
  scale: StudioVec3,
  pad = 0,
  rotation?: StudioVec3
): void {
  const extents = rotation
    ? computeOrientedWorldAabbHalfExtents(scale, rotation)
    : { x: Math.abs(scale.x) * 0.5, y: Math.abs(scale.y) * 0.5, z: Math.abs(scale.z) * 0.5 };
  const hx = extents.x + pad;
  const hy = extents.y + pad;
  const hz = extents.z + pad;
  out[offset] = pos.x - hx;
  out[offset + 1] = pos.y - hy;
  out[offset + 2] = pos.z - hz;
  out[offset + 3] = pos.x + hx;
  out[offset + 4] = pos.y + hy;
  out[offset + 5] = pos.z + hz;
}

export class StudioDragSpatialCache {
  private handle = 0;
  private syncedObstacles: StudioObject[] = [];
  private pairCap = 256;

  constructor(private readonly cellSize = 8) {}

  private ensureHandle(): number {
    if (this.handle !== 0) return this.handle;
    const kernel = getWasmKernel();
    if (!kernel) return 0;
    this.handle = kernel.bp_create(this.cellSize) >>> 0;
    if (this.handle !== 0) cleanupRegistry?.register(this, this.handle, this);
    return this.handle;
  }

  private sameObstacleList(obstacles: StudioObject[]): boolean {
    if (obstacles.length !== this.syncedObstacles.length) return false;
    for (let i = 0; i < obstacles.length; i++) {
      if (obstacles[i] !== this.syncedObstacles[i]) return false;
    }
    return true;
  }

  /**
   * Returns only the obstacles whose AABBs overlap the expanded query box around
   * `(candidatePos, candidateScale)`. Returns `null` when WASM is unavailable.
   */
  public queryNearbyObstacles(
    candidatePos: StudioVec3,
    candidateScale: StudioVec3,
    obstacles: StudioObject[],
    queryPadding = 1.0,
    candidateRotation?: StudioVec3
  ): StudioObject[] | null {
    const kernel = getWasmKernel();
    if (!kernel) return null;
    const handle = this.ensureHandle();
    if (handle === 0) return null;

    const total = obstacles.length + 1;
    if (!this.sameObstacleList(obstacles)) {
      this.syncedObstacles = obstacles.slice();
      kernel.scratch_reset();
      const aabbPtr = kernel.scratch_alloc(total * 6 * 4, 4);
      const flagPtr = kernel.scratch_alloc(total, 4);
      const shapePtr = kernel.scratch_alloc(total * 16 * 4, 4);

      const mem = kernel.memory.buffer;
      const aabbs = new Float32Array(mem, aabbPtr, total * 6);
      const flags = new Uint8Array(mem, flagPtr, total);

      writeObjAabb(aabbs, 0, candidatePos, candidateScale, queryPadding, candidateRotation);
      flags[0] = FLAG_DYNAMIC | FLAG_CAN_QUERY;

      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        writeObjAabb(aabbs, (i + 1) * 6, obs.position, obs.scale, 0, obs.rotation);
        flags[i + 1] = FLAG_CAN_QUERY;
      }
      kernel.bp_sync_all(handle, aabbPtr, flagPtr, shapePtr, total);
    } else {
      kernel.scratch_reset();
      const idxPtr = kernel.scratch_alloc(4, 4);
      const aabbPtr = kernel.scratch_alloc(6 * 4, 4);
      const flagPtr = kernel.scratch_alloc(4, 4);
      const shapePtr = kernel.scratch_alloc(16 * 4, 4);

      const mem = kernel.memory.buffer;
      new Uint32Array(mem, idxPtr, 1)[0] = 0;
      writeObjAabb(new Float32Array(mem, aabbPtr, 6), 0, candidatePos, candidateScale, queryPadding, candidateRotation);
      new Uint8Array(mem, flagPtr, 1)[0] = FLAG_DYNAMIC | FLAG_CAN_QUERY;
      kernel.bp_update_dirty(handle, idxPtr, aabbPtr, flagPtr, shapePtr, 1);
    }

    while (true) {
      kernel.scratch_reset();
      const outPtr = kernel.scratch_alloc(this.pairCap * 2 * 4, 4);
      const count = kernel.bp_pairs(handle, outPtr, this.pairCap) >>> 0;
      if (count === U32_MAX) {
        this.pairCap *= 2;
        continue;
      }
      if (count === 0) return [];
      const pairs = new Uint32Array(kernel.memory.buffer, outPtr, count * 2);
      const nearby: StudioObject[] = [];
      for (let k = 0; k < count; k++) {
        const a = pairs[k * 2];
        const b = pairs[k * 2 + 1];
        const obsIdx = a === 0 ? b - 1 : b === 0 ? a - 1 : -1;
        if (obsIdx >= 0 && obsIdx < this.syncedObstacles.length) {
          nearby.push(this.syncedObstacles[obsIdx]);
        }
      }
      return nearby;
    }
  }

  public dispose(): void {
    if (this.handle !== 0) {
      cleanupRegistry?.unregister(this);
      getWasmKernel()?.bp_destroy(this.handle);
      this.handle = 0;
    }
    this.syncedObstacles = [];
  }
}

const sharedDragSpatialCache = new StudioDragSpatialCache(8);

export function filterDragObstaclesWasm(
  candidatePos: StudioVec3,
  candidateScale: StudioVec3,
  obstacles: StudioObject[],
  candidateRotation?: StudioVec3
): StudioObject[] {
  if (obstacles.length < WASM_DRAG_COLLISION_THRESHOLD) return obstacles;
  const pad = Math.max(Math.abs(candidateScale.x), Math.abs(candidateScale.y), Math.abs(candidateScale.z)) * 0.5 + 0.5;
  return sharedDragSpatialCache.queryNearbyObstacles(
    candidatePos,
    candidateScale,
    obstacles,
    pad,
    candidateRotation
  ) ?? obstacles;
}
