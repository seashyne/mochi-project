// Persistent Rust WASM spatial-hash broadphase and batched multi-shape raycast bridge.
// Static bodies are uploaded once; subsequent substeps only upload moved/changed bodies.

import type { RigidBody } from './body';
import type { RaycastOptions } from './raycastFilter';
import type { AABB, RaycastHit } from './types';
import { getWasmKernel } from './wasmPhysics';
import {
  FILTER_HAS_EXCLUDE,
  FILTER_HAS_INCLUDE,
  FILTER_INCLUDE_TRIGGERS,
  FILTER_RESPECT_CAN_QUERY,
  U32_MAX,
  encodeBodyFlags,
  unpackBatchRaycastHits,
  writeBodyAabb,
  writeBodyShape,
  writeRayQueries,
  type BatchRayQuery
} from './wasmBroadphase.helpers';

export type { BatchRayQuery };

const cleanupRegistry =
  typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<number>((handle) => {
        getWasmKernel()?.bp_destroy(handle);
      })
    : null;

export class WasmSpatialIndex {
  private handle = 0;
  private list: RigidBody[] = [];
  private idToIndex = new Map<string, number>();
  private aabbSnapshots: AABB[] = [];
  private flagSnapshots = new Uint8Array(0);
  private dirtyIndices: number[] = [];
  private pairCapacity = 1024;

  constructor(private readonly cellSize = 16) {}

  private ensureHandle(): number {
    if (this.handle !== 0) return this.handle;
    const kernel = getWasmKernel();
    if (!kernel) return 0;
    this.handle = kernel.bp_create(this.cellSize) >>> 0;
    if (this.handle !== 0) cleanupRegistry?.register(this, this.handle, this);
    return this.handle;
  }

  public sync(bodies: RigidBody[]): boolean {
    const kernel = getWasmKernel();
    if (!kernel) return false;
    const handle = this.ensureHandle();
    if (handle === 0) return false;

    const n = bodies.length;
    let same = n === this.list.length;
    if (same) {
      for (let i = 0; i < n; i++) {
        if (this.list[i] !== bodies[i]) { same = false; break; }
      }
    }

    if (!same) {
      this.list = bodies;
      this.idToIndex.clear();
      this.aabbSnapshots = new Array(n);
      this.flagSnapshots = new Uint8Array(n);

      kernel.scratch_reset();
      const aabbPtr = kernel.scratch_alloc(Math.max(1, n * 6) * 4, 4);
      const flagPtr = kernel.scratch_alloc(Math.max(1, n), 4);
      const shapePtr = kernel.scratch_alloc(Math.max(1, n * 16) * 4, 4);

      const mem = kernel.memory.buffer;
      const aabbs = new Float32Array(mem, aabbPtr, n * 6);
      const flags = new Uint8Array(mem, flagPtr, n);
      const shapes = new Float32Array(mem, shapePtr, n * 16);

      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        const aabb = b.getAABB();
        const fl = encodeBodyFlags(b);
        this.idToIndex.set(b.id, i);
        this.aabbSnapshots[i] = aabb;
        this.flagSnapshots[i] = fl;
        writeBodyAabb(aabbs, i * 6, aabb);
        flags[i] = fl;
        writeBodyShape(shapes, i * 16, b);
      }
      kernel.bp_sync_all(handle, aabbPtr, flagPtr, shapePtr, n);
      return true;
    }

    const dirty = this.dirtyIndices;
    dirty.length = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      const aabb = b.getAABB();
      const fl = encodeBodyFlags(b);
      if (this.aabbSnapshots[i] !== aabb || this.flagSnapshots[i] !== fl) {
        this.aabbSnapshots[i] = aabb;
        this.flagSnapshots[i] = fl;
        dirty.push(i);
      }
    }
    if (dirty.length === 0) return true;

    const d = dirty.length;
    kernel.scratch_reset();
    const idxPtr = kernel.scratch_alloc(d * 4, 4);
    const aabbPtr = kernel.scratch_alloc(d * 6 * 4, 4);
    const flagPtr = kernel.scratch_alloc(d, 4);
    const shapePtr = kernel.scratch_alloc(d * 16 * 4, 4);

    const mem = kernel.memory.buffer;
    const idxs = new Uint32Array(mem, idxPtr, d);
    const aabbs = new Float32Array(mem, aabbPtr, d * 6);
    const flags = new Uint8Array(mem, flagPtr, d);
    const shapes = new Float32Array(mem, shapePtr, d * 16);

    for (let k = 0; k < d; k++) {
      const i = dirty[k];
      idxs[k] = i;
      writeBodyAabb(aabbs, k * 6, this.aabbSnapshots[i]);
      flags[k] = this.flagSnapshots[i];
      writeBodyShape(shapes, k * 16, bodies[i]);
    }
    kernel.bp_update_dirty(handle, idxPtr, aabbPtr, flagPtr, shapePtr, d);
    return true;
  }

  public forEachPair(bodies: RigidBody[], visit: (a: RigidBody, b: RigidBody) => void): boolean {
    if (!this.sync(bodies)) return false;
    const kernel = getWasmKernel()!;

    while (true) {
      kernel.scratch_reset();
      const outPtr = kernel.scratch_alloc(this.pairCapacity * 2 * 4, 4);
      const count = kernel.bp_pairs(this.handle, outPtr, this.pairCapacity) >>> 0;
      if (count === U32_MAX) {
        this.pairCapacity *= 2;
        continue;
      }
      if (count === 0) return true;
      const pairs = new Uint32Array(kernel.memory.buffer, outPtr, count * 2).slice();
      for (let k = 0; k < count; k++) {
        visit(bodies[pairs[k * 2]], bodies[pairs[k * 2 + 1]]);
      }
      return true;
    }
  }

  public raycastBatch(
    bodies: RigidBody[],
    rays: BatchRayQuery[],
    options?: RaycastOptions
  ): RaycastHit[] | null {
    if (bodies.some(body => body.surface) || !this.sync(bodies)) return null;
    const kernel = getWasmKernel()!;
    const rayCount = rays.length;
    if (rayCount === 0) return [];

    const n = bodies.length;
    let filterFlags = 0;
    if (options?.includeTriggers === true) filterFlags |= FILTER_INCLUDE_TRIGGERS;
    if (options?.respectCanQuery !== false) filterFlags |= FILTER_RESPECT_CAN_QUERY;
    const hasIgnorePassThrough = Boolean(options?.ignorePassThrough);
    const hasExplicitExclude = Boolean(options?.excludeBodyIds && options.excludeBodyIds.size > 0);
    const hasExclude = hasExplicitExclude || hasIgnorePassThrough;
    const hasInclude = Boolean(options?.includeBodyIds);
    if (hasExclude) filterFlags |= FILTER_HAS_EXCLUDE;
    if (hasInclude) filterFlags |= FILTER_HAS_INCLUDE;

    const ignoreIndex = options?.ignoreBodyId
      ? (this.idToIndex.get(options.ignoreBodyId) ?? -1)
      : -1;

    kernel.scratch_reset();
    const raysPtr = kernel.scratch_alloc(rayCount * 7 * 4, 4);
    const exclPtr = hasExclude ? kernel.scratch_alloc(Math.max(1, n), 4) : 0;
    const inclPtr = hasInclude ? kernel.scratch_alloc(Math.max(1, n), 4) : 0;
    const outIdxPtr = kernel.scratch_alloc(rayCount * 4, 4);
    const outDatPtr = kernel.scratch_alloc(rayCount * 4 * 4, 4);

    const mem = kernel.memory.buffer;
    writeRayQueries(new Float32Array(mem, raysPtr, rayCount * 7), rays);

    if (hasExclude) {
      const excl = new Uint8Array(mem, exclPtr, n);
      excl.fill(0);
      if (options?.excludeBodyIds) {
        for (const id of options.excludeBodyIds) {
          const idx = this.idToIndex.get(id);
          if (idx !== undefined) excl[idx] = 1;
        }
      }
      if (hasIgnorePassThrough) {
        for (let i = 0; i < n; i++) {
          if (bodies[i].isPassThrough) excl[i] = 1;
        }
      }
    }
    if (hasInclude && options?.includeBodyIds) {
      const incl = new Uint8Array(mem, inclPtr, n);
      incl.fill(0);
      for (const id of options.includeBodyIds) {
        const idx = this.idToIndex.get(id);
        if (idx !== undefined) incl[idx] = 1;
      }
    }

    kernel.bp_raycast_batch(
      this.handle, raysPtr, rayCount,
      filterFlags, ignoreIndex, exclPtr, inclPtr,
      outIdxPtr, outDatPtr
    );

    const afterMem = kernel.memory.buffer;
    return unpackBatchRaycastHits(
      bodies,
      rays,
      new Int32Array(afterMem, outIdxPtr, rayCount),
      new Float32Array(afterMem, outDatPtr, rayCount * 4)
    );
  }

  public dispose(): void {
    if (this.handle !== 0) {
      cleanupRegistry?.unregister(this);
      getWasmKernel()?.bp_destroy(this.handle);
      this.handle = 0;
    }
    this.list = [];
    this.idToIndex.clear();
    this.aabbSnapshots = [];
    this.flagSnapshots = new Uint8Array(0);
    this.dirtyIndices.length = 0;
  }
}
