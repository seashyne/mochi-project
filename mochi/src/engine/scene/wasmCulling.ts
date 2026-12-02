// Batch SoA frustum + distance visibility culling and 3-tier LOD classifier in Rust/WASM.
// Provides a TypeScript reference implementation for fallback and exact parity testing.

import { getWasmKernel } from '../physics/wasmPhysics';

export interface CullLodInput {
  /** Flattened `[x, y, z, radius, maxDist]` per object (`count * 5`). */
  spheres: Float32Array;
  /** Optional 6 frustum planes `[nx, ny, nz, d]` (`24` floats). */
  frustumPlanes?: Float32Array | null;
  camX: number;
  camY: number;
  camZ: number;
  lod0Dist: number;
  lod1Dist: number;
}

/** TypeScript reference matching `cull_and_lod_batch`: 0=culled, 1=LOD0, 2=LOD1, 3=LOD2. */
export function cullAndLodBatchTypeScript(
  input: CullLodInput,
  outStatus = new Uint8Array(Math.floor(input.spheres.length / 5))
): { visibleCount: number; status: Uint8Array } {
  const { spheres, frustumPlanes, camX, camY, camZ, lod0Dist, lod1Dist } = input;
  const count = Math.floor(spheres.length / 5);
  const lod0Sq = lod0Dist * lod0Dist;
  const lod1Sq = lod1Dist * lod1Dist;
  let visibleCount = 0;

  for (let i = 0; i < count; i += 1) {
    const base = i * 5;
    const x = spheres[base];
    const y = spheres[base + 1];
    const z = spheres[base + 2];
    const radius = spheres[base + 3];
    const maxDist = spheres[base + 4];

    const dx = x - camX;
    const dy = y - camY;
    const dz = z - camZ;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq > maxDist * maxDist) {
      outStatus[i] = 0;
      continue;
    }

    if (frustumPlanes && frustumPlanes.length >= 24) {
      let inside = true;
      for (let p = 0; p < 6; p += 1) {
        const pb = p * 4;
        const signed = frustumPlanes[pb] * x + frustumPlanes[pb + 1] * y + frustumPlanes[pb + 2] * z + frustumPlanes[pb + 3];
        if (signed < -radius) {
          inside = false;
          break;
        }
      }
      if (!inside) {
        outStatus[i] = 0;
        continue;
      }
    }

    outStatus[i] = distSq <= lod0Sq ? 1 : distSq <= lod1Sq ? 2 : 3;
    visibleCount += 1;
  }

  return { visibleCount, status: outStatus };
}

/** Classifies visibility & LOD tiers in one Rust/WASM pass, falling back to TypeScript. */
export function cullAndLodBatch(
  input: CullLodInput,
  outStatus = new Uint8Array(Math.floor(input.spheres.length / 5))
): { visibleCount: number; status: Uint8Array } {
  const kernel = getWasmKernel();
  const count = Math.floor(input.spheres.length / 5);
  if (!kernel?.cull_and_lod_batch || count === 0) {
    return cullAndLodBatchTypeScript(input, outStatus);
  }

  const hasPlanes = Boolean(input.frustumPlanes && input.frustumPlanes.length >= 24);
  kernel.scratch_reset();
  const sPtr = kernel.scratch_alloc(count * 20, 4);
  const pPtr = hasPlanes ? kernel.scratch_alloc(24 * 4, 4) : 0;
  const outPtr = kernel.scratch_alloc(count, 4);

  const mem = kernel.memory.buffer;
  new Float32Array(mem, sPtr, count * 5).set(input.spheres.subarray(0, count * 5));
  if (hasPlanes && input.frustumPlanes) {
    new Float32Array(mem, pPtr, 24).set(input.frustumPlanes.subarray(0, 24));
  }

  const visibleCount = kernel.cull_and_lod_batch(
    sPtr,
    count,
    pPtr,
    input.camX,
    input.camY,
    input.camZ,
    input.lod0Dist,
    input.lod1Dist,
    outPtr
  );

  outStatus.set(new Uint8Array(kernel.memory.buffer, outPtr, count));
  return { visibleCount, status: outStatus };
}
