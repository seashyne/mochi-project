// Rust WASM bridge for transform-delta quantization/filtering and authoritative
// movement reconciliation (docs/PLATFORM_ROADMAP.md Section 8: movement & wire codecs).

import { getWasmKernel } from '../physics/wasmPhysics';
import type { DeltaEntry, TransformSample } from './replication';

export interface MovementEnvelopeLimits {
  maxSpeed: number;
  maxVerticalStep: number;
  maxTeleport: number;
  bounds?: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
}

export const DEFAULT_ENVELOPE_LIMITS: MovementEnvelopeLimits = {
  maxSpeed: 18,
  maxVerticalStep: 40,
  maxTeleport: 25
};

export type ReconcileReason = 'non-finite' | 'teleport' | 'speed' | 'bounds';

export interface ReconcileStepInput {
  previous: { x: number; y: number; z: number };
  reported: { x: number; y: number; z: number };
  elapsedMs: number;
}

export interface ReconcileStepOutput {
  accepted: boolean;
  x: number;
  y: number;
  z: number;
  reason?: ReconcileReason;
}

const REASONS: (ReconcileReason | undefined)[] = [
  undefined,
  'non-finite',
  'teleport',
  'speed',
  'bounds'
];

/**
 * Quantizes and filters `writableSamples` against `shadow` using the Rust WASM kernel.
 * Mutates `shadow` in place for changed entries and returns the emitted `DeltaEntry[]`.
 */
export function filterTransformDeltasWasm(
  writableSamples: TransformSample[],
  shadow: Map<string, DeltaEntry>,
  posStep: number,
  rotStep: number,
  posEps: number,
  rotEps: number
): DeltaEntry[] | null {
  const kernel = getWasmKernel();
  const n = writableSamples.length;
  if (!kernel || n === 0) return null;

  kernel.scratch_reset();
  const shadowPtr = kernel.scratch_alloc(n * 4 * 8, 8);
  const hasShadowPtr = kernel.scratch_alloc(n, 4);
  const currPtr = kernel.scratch_alloc(n * 4 * 8, 8);
  const outIdxPtr = kernel.scratch_alloc(n * 4, 4);
  const outQPtr = kernel.scratch_alloc(n * 4 * 8, 8);

  const mem = kernel.memory.buffer;
  const shadowBuf = new Float64Array(mem, shadowPtr, n * 4);
  const hasBuf = new Uint8Array(mem, hasShadowPtr, n);
  const currBuf = new Float64Array(mem, currPtr, n * 4);

  for (let i = 0; i < n; i++) {
    const s = writableSamples[i];
    const b = i * 4;
    currBuf[b] = s.x;
    currBuf[b + 1] = s.y;
    currBuf[b + 2] = s.z;
    currBuf[b + 3] = s.ry;
    const prev = shadow.get(s.id);
    if (prev) {
      hasBuf[i] = 1;
      shadowBuf[b] = prev.x;
      shadowBuf[b + 1] = prev.y;
      shadowBuf[b + 2] = prev.z;
      shadowBuf[b + 3] = prev.ry;
    } else {
      hasBuf[i] = 0;
    }
  }

  const changedCount = kernel.filter_transform_deltas(
    shadowPtr, hasShadowPtr, currPtr, n,
    posStep, rotStep, posEps, rotEps,
    outIdxPtr, outQPtr
  ) >>> 0;

  if (changedCount === 0) return [];

  const afterMem = kernel.memory.buffer;
  const idxs = new Uint32Array(afterMem, outIdxPtr, changedCount);
  const quant = new Float64Array(afterMem, outQPtr, changedCount * 4);
  const entries: DeltaEntry[] = new Array(changedCount);

  for (let k = 0; k < changedCount; k++) {
    const sample = writableSamples[idxs[k]];
    const qb = k * 4;
    const entry: DeltaEntry = {
      id: sample.id,
      x: quant[qb],
      y: quant[qb + 1],
      z: quant[qb + 2],
      ry: quant[qb + 3]
    };
    shadow.set(sample.id, entry);
    entries[k] = entry;
  }
  return entries;
}

/** Pure TypeScript reference for batched authoritative movement reconciliation. */
export function reconcileMovementBatchTypeScript(
  steps: ReconcileStepInput[],
  limits: MovementEnvelopeLimits = DEFAULT_ENVELOPE_LIMITS
): ReconcileStepOutput[] {
  const out: ReconcileStepOutput[] = new Array(steps.length);
  const b = limits.bounds;
  for (let i = 0; i < steps.length; i++) {
    const { previous, reported, elapsedMs } = steps[i];
    const px = Number.isFinite(previous.x) ? previous.x : 0;
    const py = Number.isFinite(previous.y) ? previous.y : 0;
    const pz = Number.isFinite(previous.z) ? previous.z : 0;
    const { x: nx, y: ny, z: nz } = reported;

    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
      out[i] = { accepted: false, x: px, y: py, z: pz, reason: 'non-finite' };
      continue;
    }

    const dt = Math.max(Number.isFinite(elapsedMs) ? elapsedMs : 50, 50) * 0.001;
    const dx = nx - px;
    const dz = nz - pz;
    const horiz = Math.hypot(dx, dz);
    const vert = Math.abs(ny - py);
    const total = Math.hypot(horiz, vert);

    if (total > limits.maxTeleport || vert > limits.maxVerticalStep) {
      out[i] = { accepted: false, x: px, y: py, z: pz, reason: 'teleport' };
      continue;
    }

    const allowed = limits.maxSpeed * dt;
    if (horiz > allowed) {
      const scale = allowed / horiz;
      out[i] = { accepted: false, x: px + dx * scale, y: ny, z: pz + dz * scale, reason: 'speed' };
      continue;
    }

    if (b && (nx < b.minX || nx > b.maxX || ny < b.minY || ny > b.maxY || nz < b.minZ || nz > b.maxZ)) {
      out[i] = {
        accepted: false,
        x: Math.min(b.maxX, Math.max(b.minX, nx)),
        y: Math.min(b.maxY, Math.max(b.minY, ny)),
        z: Math.min(b.maxZ, Math.max(b.minZ, nz)),
        reason: 'bounds'
      };
      continue;
    }

    out[i] = { accepted: true, x: nx, y: ny, z: nz };
  }
  return out;
}

/** Reconciles a batch of movement reports through the Rust WASM kernel. */
export function reconcileMovementBatch(
  steps: ReconcileStepInput[],
  limits: MovementEnvelopeLimits = DEFAULT_ENVELOPE_LIMITS,
  useKernel = true
): ReconcileStepOutput[] {
  const kernel = useKernel ? getWasmKernel() : null;
  const n = steps.length;
  if (!kernel || n === 0) return reconcileMovementBatchTypeScript(steps, limits);

  kernel.scratch_reset();
  const prevPtr = kernel.scratch_alloc(n * 3 * 4, 4);
  const repPtr = kernel.scratch_alloc(n * 3 * 4, 4);
  const dtPtr = kernel.scratch_alloc(n * 4, 4);
  const limPtr = kernel.scratch_alloc(10 * 4, 4);
  const outPosPtr = kernel.scratch_alloc(n * 3 * 4, 4);
  const outStatPtr = kernel.scratch_alloc(n, 4);

  const mem = kernel.memory.buffer;
  const prev = new Float32Array(mem, prevPtr, n * 3);
  const rep = new Float32Array(mem, repPtr, n * 3);
  const dt = new Float32Array(mem, dtPtr, n);
  const lim = new Float32Array(mem, limPtr, 10);

  for (let i = 0; i < n; i++) {
    const s = steps[i];
    const b = i * 3;
    prev[b] = s.previous.x; prev[b + 1] = s.previous.y; prev[b + 2] = s.previous.z;
    rep[b] = s.reported.x; rep[b + 1] = s.reported.y; rep[b + 2] = s.reported.z;
    dt[i] = s.elapsedMs;
  }

  const b = limits.bounds;
  lim[0] = limits.maxSpeed;
  lim[1] = limits.maxVerticalStep;
  lim[2] = limits.maxTeleport;
  lim[3] = b ? 1 : 0;
  lim[4] = b?.minX ?? 0; lim[5] = b?.maxX ?? 0;
  lim[6] = b?.minY ?? 0; lim[7] = b?.maxY ?? 0;
  lim[8] = b?.minZ ?? 0; lim[9] = b?.maxZ ?? 0;

  kernel.reconcile_movement_batch(prevPtr, repPtr, dtPtr, n, limPtr, outPosPtr, outStatPtr);

  const afterMem = kernel.memory.buffer;
  const outPos = new Float32Array(afterMem, outPosPtr, n * 3);
  const outStat = new Uint8Array(afterMem, outStatPtr, n);
  const results: ReconcileStepOutput[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const code = outStat[i];
    const o = i * 3;
    const reason = REASONS[code];
    results[i] = reason
      ? { accepted: false, x: outPos[o], y: outPos[o + 1], z: outPos[o + 2], reason }
      : { accepted: true, x: outPos[o], y: outPos[o + 1], z: outPos[o + 2] };
  }
  return results;
}
