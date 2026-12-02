// Batch keyframe & cubic-bezier animation sampler backed by Rust/WASM.
// Evaluates N flattened animation channel tracks in one zero-copy scratch pass,
// keeping a TypeScript reference implementation for fallback and parity verification.

import { getWasmKernel } from '../physics/wasmPhysics';
import { cubicBezierEase } from './bezier';

export const ANIM_EASE_LINEAR = 0;
export const ANIM_EASE_STEP = 1;
export const ANIM_EASE_BEZIER = 2;

export interface FlatAnimationBatch {
  times: Float32Array;
  valuesXyz: Float32Array;
  easings: Uint8Array;
  beziers4f: Float32Array;
  trackOffsets: Uint32Array;
  trackCounts: Uint32Array;
  evalTimes: Float32Array;
}

/** Pure TypeScript reference implementation matching `sample_animation_batch`. */
export function sampleAnimationBatchTypeScript(
  batch: FlatAnimationBatch,
  outXyz: Float32Array = new Float32Array(batch.trackOffsets.length * 3)
): Float32Array {
  const { times, valuesXyz, easings, beziers4f, trackOffsets, trackCounts, evalTimes } = batch;
  const trackCount = trackOffsets.length;
  const totalKeys = times.length;

  for (let ti = 0; ti < trackCount; ti += 1) {
    const off = trackOffsets[ti];
    const len = trackCounts[ti];
    const outBase = ti * 3;
    if (len === 0 || off + len > totalKeys) {
      outXyz[outBase] = 0;
      outXyz[outBase + 1] = 0;
      outXyz[outBase + 2] = 0;
      continue;
    }

    const time = evalTimes[ti];
    if (len === 1 || time <= times[off]) {
      const v = off * 3;
      outXyz[outBase] = valuesXyz[v];
      outXyz[outBase + 1] = valuesXyz[v + 1];
      outXyz[outBase + 2] = valuesXyz[v + 2];
      continue;
    }
    const lastIdx = off + len - 1;
    if (time >= times[lastIdx]) {
      const v = lastIdx * 3;
      outXyz[outBase] = valuesXyz[v];
      outXyz[outBase + 1] = valuesXyz[v + 1];
      outXyz[outBase + 2] = valuesXyz[v + 2];
      continue;
    }

    let lo = 0;
    let hi = len - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (times[off + mid] <= time) lo = mid + 1;
      else hi = mid;
    }
    const rightIdx = off + Math.max(1, Math.min(len - 1, lo));
    const leftIdx = rightIdx - 1;
    const lv = leftIdx * 3;

    const easeKind = easings[leftIdx];
    if (easeKind === ANIM_EASE_STEP) {
      outXyz[outBase] = valuesXyz[lv];
      outXyz[outBase + 1] = valuesXyz[lv + 1];
      outXyz[outBase + 2] = valuesXyz[lv + 2];
      continue;
    }

    const span = times[rightIdx] - times[leftIdx];
    const linear = span > 0 ? (time - times[leftIdx]) / span : 0;
    const alpha =
      easeKind === ANIM_EASE_BEZIER
        ? cubicBezierEase(
            [
              beziers4f[leftIdx * 4],
              beziers4f[leftIdx * 4 + 1],
              beziers4f[leftIdx * 4 + 2],
              beziers4f[leftIdx * 4 + 3]
            ],
            linear
          )
        : linear;

    const rv = rightIdx * 3;
    outXyz[outBase] = valuesXyz[lv] + (valuesXyz[rv] - valuesXyz[lv]) * alpha;
    outXyz[outBase + 1] = valuesXyz[lv + 1] + (valuesXyz[rv + 1] - valuesXyz[lv + 1]) * alpha;
    outXyz[outBase + 2] = valuesXyz[lv + 2] + (valuesXyz[rv + 2] - valuesXyz[lv + 2]) * alpha;
  }

  return outXyz;
}

/** Samples all animation tracks in one Rust/WASM pass, falling back to TypeScript. */
export function sampleAnimationBatch(
  batch: FlatAnimationBatch,
  outXyz: Float32Array = new Float32Array(batch.trackOffsets.length * 3)
): Float32Array {
  const kernel = getWasmKernel();
  const trackCount = batch.trackOffsets.length;
  const totalKeys = batch.times.length;
  if (!kernel?.sample_animation_batch || trackCount === 0 || totalKeys === 0) {
    return sampleAnimationBatchTypeScript(batch, outXyz);
  }

  kernel.scratch_reset();
  const tPtr = kernel.scratch_alloc(batch.times.byteLength, 4);
  const vPtr = kernel.scratch_alloc(batch.valuesXyz.byteLength, 4);
  const ePtr = kernel.scratch_alloc(batch.easings.byteLength, 4);
  const bPtr = kernel.scratch_alloc(batch.beziers4f.byteLength, 4);
  const offPtr = kernel.scratch_alloc(batch.trackOffsets.byteLength, 4);
  const cntPtr = kernel.scratch_alloc(batch.trackCounts.byteLength, 4);
  const etPtr = kernel.scratch_alloc(batch.evalTimes.byteLength, 4);
  const outPtr = kernel.scratch_alloc(trackCount * 12, 4);

  const mem = kernel.memory.buffer;
  new Float32Array(mem, tPtr, totalKeys).set(batch.times);
  new Float32Array(mem, vPtr, totalKeys * 3).set(batch.valuesXyz);
  new Uint8Array(mem, ePtr, totalKeys).set(batch.easings);
  new Float32Array(mem, bPtr, totalKeys * 4).set(batch.beziers4f);
  new Uint32Array(mem, offPtr, trackCount).set(batch.trackOffsets);
  new Uint32Array(mem, cntPtr, trackCount).set(batch.trackCounts);
  new Float32Array(mem, etPtr, trackCount).set(batch.evalTimes);

  kernel.sample_animation_batch(
    tPtr, vPtr, ePtr, bPtr, totalKeys, offPtr, cntPtr, etPtr, trackCount, outPtr
  );

  outXyz.set(new Float32Array(kernel.memory.buffer, outPtr, trackCount * 3));
  return outXyz;
}
