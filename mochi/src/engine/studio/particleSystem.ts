// Pooled GPU point emitter for Studio Particle objects. One Points draw call per
// emitter, backed by zero-copy WASM SoA memory when the kernel is loaded and a
// bit-identical TypeScript fallback otherwise.

import * as THREE from 'three';
import type { ParticleDef } from './advancedTypes';
import type { StudioObject } from './types';
import {
  PARTICLE_HIDDEN_Y,
  WasmParticleSlab,
  stepParticlesTypeScript
} from './particleWasm';

const MAX_PARTICLES = 2000;

export class ParticleEmitter {
  readonly objectId: string;
  private readonly points: THREE.Points;
  private readonly slab: WasmParticleSlab | null;
  private positions: Float32Array;
  private colors: Float32Array;
  private readonly velocities: Float32Array | null;
  private readonly life: Float32Array | null;
  private readonly maxLife: Float32Array | null;
  private readonly baseColor: THREE.Color;
  private readonly endColor: THREE.Color | null;
  private readonly capacity: number;
  private readonly def: ParticleDef;
  private readonly origin: THREE.Vector3;
  private accumulator = 0;
  private cursor = 0;
  private seed = 1;

  constructor(
    obj: StudioObject,
    def: ParticleDef,
    private readonly scene: THREE.Scene,
    useKernel = true
  ) {
    this.objectId = obj.id;
    this.def = def;
    this.baseColor = new THREE.Color(def.color);
    this.endColor = def.endColor ? new THREE.Color(def.endColor) : null;
    this.origin = new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z);
    this.capacity = Math.min(MAX_PARTICLES, Math.max(1, Math.ceil(def.rate * def.lifetime) + 8));

    this.slab = useKernel ? WasmParticleSlab.create(this.capacity) : null;
    if (this.slab) {
      this.positions = this.slab.positions;
      this.colors = this.slab.colors;
      this.velocities = null;
      this.life = null;
      this.maxLife = null;
    } else {
      this.positions = new Float32Array(this.capacity * 3);
      this.colors = new Float32Array(this.capacity * 3);
      this.velocities = new Float32Array(this.capacity * 3);
      this.life = new Float32Array(this.capacity);
      this.maxLife = new Float32Array(this.capacity);
      for (let i = 0; i < this.capacity; i++) this.positions[i * 3 + 1] = PARTICLE_HIDDEN_Y;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const useAdditive = def.blending ? def.blending === 'additive' : def.shape === 'spark';
    const opacity = typeof def.opacity === 'number' ? def.opacity : (def.shape === 'spark' ? 0.9 : 0.55);
    const material = new THREE.PointsMaterial({
      size: def.size,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      sizeAttenuation: true,
      blending: useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.name = `particles_${obj.id}`;
    this.scene.add(this.points);
  }

  syncOrigin(pos: { x: number; y: number; z: number }): void {
    this.origin.set(pos.x, pos.y, pos.z);
  }

  update(dt: number): void {
    if (!this.def.enabled) return;
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.accumulator += this.def.rate * step;
    const spawnCount = Math.floor(this.accumulator);
    this.accumulator -= spawnCount;

    const params = {
      originX: this.origin.x,
      originY: this.origin.y,
      originZ: this.origin.z,
      baseR: this.baseColor.r,
      baseG: this.baseColor.g,
      baseB: this.baseColor.b,
      spread: this.def.spread,
      speed: this.def.speed,
      gravity: this.def.gravity,
      lifetime: this.def.lifetime,
      spawnCount,
      cursor: this.cursor,
      seed: this.seed,
      dt: step
    };

    const posAttr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.points.geometry.getAttribute('color') as THREE.BufferAttribute;

    if (this.slab) {
      const res = this.slab.step(params);
      this.cursor = res.cursor;
      this.seed = res.seed;
      if (this.positions !== this.slab.positions) {
        this.positions = this.slab.positions;
        this.colors = this.slab.colors;
        posAttr.array = this.positions;
        colAttr.array = this.colors;
      }
    } else {
      const res = stepParticlesTypeScript(
        this.positions,
        this.colors,
        this.velocities!,
        this.life!,
        this.maxLife!,
        this.capacity,
        params
      );
      this.cursor = res.cursor;
      this.seed = res.seed;
    }

    if (this.endColor) {
      const baseMax = Math.max(this.baseColor.r, this.baseColor.g, this.baseColor.b, 0.001);
      for (let i = 0; i < this.capacity; i++) {
        const i3 = i * 3;
        if (this.positions[i3 + 1] <= PARTICLE_HIDDEN_Y + 1) continue;
        const lifeFrac = Math.min(1, Math.max(0, Math.max(this.colors[i3], this.colors[i3 + 1], this.colors[i3 + 2]) / baseMax));
        const inv = 1 - lifeFrac;
        this.colors[i3] = (this.baseColor.r * lifeFrac + this.endColor.r * inv) * lifeFrac;
        this.colors[i3 + 1] = (this.baseColor.g * lifeFrac + this.endColor.g * inv) * lifeFrac;
        this.colors[i3 + 2] = (this.baseColor.b * lifeFrac + this.endColor.b * inv) * lifeFrac;
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  get particleCount(): number {
    return this.capacity;
  }

  get usesKernel(): boolean {
    return this.slab !== null;
  }

  dispose(): void {
    this.slab?.dispose();
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
