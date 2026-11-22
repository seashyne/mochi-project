// Zero-copy WASM particle simulation buffers and pure TypeScript parity reference.

import { getWasmKernel } from '../physics/wasmPhysics';

export const PARTICLE_HIDDEN_Y = -100000;

export interface ParticleStepParams {
  originX: number;
  originY: number;
  originZ: number;
  baseR: number;
  baseG: number;
  baseB: number;
  spread: number;
  speed: number;
  gravity: number;
  lifetime: number;
  spawnCount: number;
  cursor: number;
  seed: number;
  dt: number;
}

export interface ParticleStepResult {
  cursor: number;
  seed: number;
  alive: number;
}

/** Pure TypeScript reference step (fallback & parity target). */
export function stepParticlesTypeScript(
  positions: Float32Array,
  colors: Float32Array,
  velocities: Float32Array,
  life: Float32Array,
  maxLife: Float32Array,
  capacity: number,
  params: ParticleStepParams
): ParticleStepResult {
  let cursor = params.cursor % capacity;
  let seed = params.seed >>> 0;

  const nextRand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let s = 0; s < params.spawnCount; s++) {
    const i = cursor;
    cursor = (cursor + 1) % capacity;
    const p = i * 3;
    positions[p] = params.originX + (nextRand() - 0.5) * 0.3;
    positions[p + 1] = params.originY;
    positions[p + 2] = params.originZ + (nextRand() - 0.5) * 0.3;
    velocities[p] = (nextRand() - 0.5) * params.spread * params.speed;
    velocities[p + 1] = params.speed * (0.6 + nextRand() * 0.6);
    velocities[p + 2] = (nextRand() - 0.5) * params.spread * params.speed;
    life[i] = params.lifetime;
    maxLife[i] = params.lifetime;
  }

  let alive = 0;
  const dt = params.dt;
  const gStep = params.gravity * dt;

  for (let i = 0; i < capacity; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt;
    const p = i * 3;
    if (life[i] <= 0) {
      positions[p + 1] = PARTICLE_HIDDEN_Y;
      colors[p] = 0;
      colors[p + 1] = 0;
      colors[p + 2] = 0;
      continue;
    }
    velocities[p + 1] += gStep;
    positions[p] += velocities[p] * dt;
    positions[p + 1] += velocities[p + 1] * dt;
    positions[p + 2] += velocities[p + 2] * dt;
    const fade = life[i] / maxLife[i];
    colors[p] = params.baseR * fade;
    colors[p + 1] = params.baseG * fade;
    colors[p + 2] = params.baseB * fade;
    alive += 1;
  }

  return { cursor, seed, alive };
}

interface WasmAllocRecord {
  ptr: number;
  floats: number;
}

const particleCleanup =
  typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<WasmAllocRecord>((rec) => {
        getWasmKernel()?.free_f32_buffer(rec.ptr, rec.floats);
      })
    : null;

/**
 * Persistent Structure-of-Arrays block in WASM linear memory for zero-copy
 * particle integration. Views refresh automatically if WASM memory grows.
 */
export class WasmParticleSlab {
  private ptr: number;
  private readonly totalFloats: number;
  private readonly posOffset = 0;
  private readonly colOffset: number;
  private readonly velOffset: number;
  private readonly lifeOffset: number;
  private readonly maxLifeOffset: number;
  private readonly stateOffset: number;
  private cachedBuffer: ArrayBuffer | null = null;
  public positions!: Float32Array;
  public colors!: Float32Array;

  private constructor(
    public readonly capacity: number,
    ptr: number,
    totalFloats: number
  ) {
    this.ptr = ptr;
    this.totalFloats = totalFloats;
    this.colOffset = capacity * 3;
    this.velOffset = capacity * 6;
    this.lifeOffset = capacity * 9;
    this.maxLifeOffset = capacity * 10;
    this.stateOffset = capacity * 11;
    this.refreshViews();
    const mem = getWasmKernel()!.memory.buffer;
    new Float32Array(mem, this.ptr, totalFloats).fill(0);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = PARTICLE_HIDDEN_Y;
    particleCleanup?.register(this, { ptr, floats: totalFloats }, this);
  }

  public static create(capacity: number): WasmParticleSlab | null {
    const kernel = getWasmKernel();
    if (!kernel || capacity <= 0) return null;
    const totalFloats = capacity * 11 + 4;
    const ptr = kernel.alloc_f32_buffer(totalFloats);
    if (!ptr) return null;
    return new WasmParticleSlab(capacity, ptr, totalFloats);
  }

  /** Rebinds TypedArray views if WASM memory grew and detached the previous ArrayBuffer. */
  public refreshViews(): boolean {
    const kernel = getWasmKernel();
    if (!kernel || this.ptr === 0) return false;
    const buf = kernel.memory.buffer;
    if (this.cachedBuffer === buf) return false;
    this.cachedBuffer = buf;
    this.positions = new Float32Array(buf, this.ptr + this.posOffset * 4, this.capacity * 3);
    this.colors = new Float32Array(buf, this.ptr + this.colOffset * 4, this.capacity * 3);
    return true;
  }

  public step(params: ParticleStepParams): ParticleStepResult {
    const kernel = getWasmKernel()!;
    const base = this.ptr;
    const alive = kernel.step_particles(
      base + this.posOffset * 4,
      base + this.colOffset * 4,
      base + this.velOffset * 4,
      base + this.lifeOffset * 4,
      base + this.maxLifeOffset * 4,
      this.capacity,
      params.originX, params.originY, params.originZ,
      params.baseR, params.baseG, params.baseB,
      params.spread, params.speed, params.gravity, params.lifetime,
      params.spawnCount, params.cursor, params.seed >>> 0, params.dt,
      base + this.stateOffset * 4
    ) >>> 0;
    this.refreshViews();
    const state = new Uint32Array(kernel.memory.buffer, base + this.stateOffset * 4, 2);
    return { cursor: state[0], seed: state[1], alive };
  }

  public dispose(): void {
    if (this.ptr !== 0) {
      particleCleanup?.unregister(this);
      getWasmKernel()?.free_f32_buffer(this.ptr, this.totalFloats);
      this.ptr = 0;
      this.cachedBuffer = null;
    }
  }
}
