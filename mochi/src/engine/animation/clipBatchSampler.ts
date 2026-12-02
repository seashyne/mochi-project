// Compiles Mochi AnimationTrack lists into cached flat SoA batches and evaluates
// all tracks and channels in one single Rust/WASM `sample_animation_batch` call.

import { DEFAULT_EASE } from './bezier';
import type { AnimationKeyframe, AnimationTrack } from './clip';
import type { SampledTransform } from './sampling';
import {
  ANIM_EASE_BEZIER,
  ANIM_EASE_LINEAR,
  ANIM_EASE_STEP,
  sampleAnimationBatch,
  type FlatAnimationBatch
} from './wasmSampling';

const CHANNELS = ['position', 'rotation', 'scale'] as const;

interface ChannelSlot {
  trackIndex: number;
  channel: 0 | 1 | 2;
}

interface CompiledClipBatch {
  trackRefs: ReadonlyArray<AnimationTrack>;
  kfRefs: ReadonlyArray<AnimationKeyframe[]>;
  kfLens: number[];
  slots: ChannelSlot[];
  batch: FlatAnimationBatch;
  outXyz: Float32Array;
}

const batchCache = new WeakMap<ReadonlyArray<AnimationTrack>, CompiledClipBatch>();

function isCacheFresh(tracks: ReadonlyArray<AnimationTrack>, cached: CompiledClipBatch): boolean {
  if (cached.trackRefs.length !== tracks.length) return false;
  for (let i = 0; i < tracks.length; i += 1) {
    if (
      cached.trackRefs[i] !== tracks[i] ||
      cached.kfRefs[i] !== tracks[i].keyframes ||
      cached.kfLens[i] !== tracks[i].keyframes.length
    ) {
      return false;
    }
  }
  return true;
}

function compileTracks(tracks: ReadonlyArray<AnimationTrack>): CompiledClipBatch {
  const slots: ChannelSlot[] = [];
  const counts: number[] = [];
  let totalKeys = 0;

  for (let ti = 0; ti < tracks.length; ti += 1) {
    const kfs = tracks[ti].keyframes;
    for (let ci = 0; ci < 3; ci += 1) {
      const ch = CHANNELS[ci];
      let count = 0;
      for (let k = 0; k < kfs.length; k += 1) {
        if (kfs[k][ch] !== undefined) count += 1;
      }
      if (count > 0) {
        slots.push({ trackIndex: ti, channel: ci as 0 | 1 | 2 });
        counts.push(count);
        totalKeys += count;
      }
    }
  }

  const slotCount = slots.length;
  const times = new Float32Array(totalKeys);
  const valuesXyz = new Float32Array(totalKeys * 3);
  const easings = new Uint8Array(totalKeys);
  const beziers4f = new Float32Array(totalKeys * 4);
  const trackOffsets = new Uint32Array(slotCount);
  const trackCounts = new Uint32Array(slotCount);
  const evalTimes = new Float32Array(slotCount);

  let cursor = 0;
  for (let si = 0; si < slotCount; si += 1) {
    const { trackIndex, channel } = slots[si];
    const ch = CHANNELS[channel];
    const kfs = tracks[trackIndex].keyframes;
    trackOffsets[si] = cursor;
    trackCounts[si] = counts[si];

    for (let k = 0; k < kfs.length; k += 1) {
      const kf = kfs[k];
      const val = kf[ch];
      if (val === undefined) continue;
      times[cursor] = kf.time;
      const v = cursor * 3;
      valuesXyz[v] = val.x;
      valuesXyz[v + 1] = val.y;
      valuesXyz[v + 2] = val.z;
      if (kf.easing === 'step') {
        easings[cursor] = ANIM_EASE_STEP;
      } else if (kf.easing === 'bezier') {
        easings[cursor] = ANIM_EASE_BEZIER;
        const ease = kf.ease ?? DEFAULT_EASE;
        const b = cursor * 4;
        beziers4f[b] = ease[0];
        beziers4f[b + 1] = ease[1];
        beziers4f[b + 2] = ease[2];
        beziers4f[b + 3] = ease[3];
      } else {
        easings[cursor] = ANIM_EASE_LINEAR;
      }
      cursor += 1;
    }
  }

  return {
    trackRefs: tracks.slice(),
    kfRefs: tracks.map((t) => t.keyframes),
    kfLens: tracks.map((t) => t.keyframes.length),
    slots,
    batch: { times, valuesXyz, easings, beziers4f, trackOffsets, trackCounts, evalTimes },
    outXyz: new Float32Array(slotCount * 3)
  };
}

/**
 * Evaluates every track in `tracks` at `time` via one Rust/WASM batch call.
 * Returns an array aligned 1:1 with `tracks`.
 */
export function sampleClipTracks(
  tracks: ReadonlyArray<AnimationTrack>,
  time: number
): SampledTransform[] {
  const out: SampledTransform[] = new Array(tracks.length);
  for (let i = 0; i < tracks.length; i += 1) out[i] = {};
  if (tracks.length === 0) return out;

  let compiled = batchCache.get(tracks);
  if (!compiled || !isCacheFresh(tracks, compiled)) {
    compiled = compileTracks(tracks);
    batchCache.set(tracks, compiled);
  }
  if (compiled.slots.length === 0) return out;

  compiled.batch.evalTimes.fill(time);
  const values = sampleAnimationBatch(compiled.batch, compiled.outXyz);

  for (let si = 0; si < compiled.slots.length; si += 1) {
    const slot = compiled.slots[si];
    const base = si * 3;
    const vec = { x: values[base], y: values[base + 1], z: values[base + 2] };
    const target = out[slot.trackIndex];
    if (slot.channel === 0) target.position = vec;
    else if (slot.channel === 1) target.rotation = vec;
    else target.scale = vec;
  }

  return out;
}
