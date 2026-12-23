// Mounts advanced authoring features into any runtime host (playtest, published player).
// Terrain & standalone WaterVolume parts contribute colliders, animated 3D water waves,
// Archimedes buoyancy/swimming physics, streamed open-world chunks, constraints, lights, and emitters.

import * as THREE from 'three';
import { RaycastVehicle, type PhysicsWorld, type RaycastVehicleConfig, type RigidBody } from '../physics';
import type { PhysicsConstraint } from '../physics/constraints';
import { normalizeConstraint, normalizeParticle } from './advancedTypes';
import { animateSceneLights } from './lightTypes';
import { ParticleEmitter } from './particleSystem';
import { buildTerrainBodies } from '../terrain/collision/bodies';
import { TerrainChunkStreamer } from '../terrain/streaming/chunks';
import { animateTerrainWater } from '../terrain/water/surface';
import { sampleTerrainWorld, type TerrainWorldSample } from '../terrain/collision/sample';
import type { StudioObject } from './types';

export interface SurfacePhysicsTarget {
  getPosition: () => { x: number; y: number; z: number };
  getVelocity: () => { x: number; y: number; z: number };
  setVelocity: (v: { x: number; y: number; z: number }) => void;
}

export function isWaterVolumeObject(obj: StudioObject): boolean {
  if (obj.type === 'terrain') return false;
  if (obj.tags?.some((t) => t.toLowerCase() === 'water')) return true;
  if (obj.attributes?.water === true || obj.attributes?.isWater === true) return true;
  return false;
}

export class AdvancedFeatureRuntime {
  private bodyIds: string[] = [];
  private constraintIds: string[] = [];
  private emitters: ParticleEmitter[] = [];
  private terrains: StudioObject[] = [];
  private streamers: TerrainChunkStreamer[] = [];
  private waterVolumes: StudioObject[] = [];
  private vehicles: Map<string, RaycastVehicle> = new Map();
  private waterTime = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  /** Idempotent: safe to call again when chunked streaming changes the object set. */
  mount(objects: StudioObject[]): void {
    this.unmount();
    for (const obj of objects) {
      if (obj.type === 'terrain' && obj.terrain) {
        if (obj.terrain.streaming?.enabled) {
          const streamer = new TerrainChunkStreamer(obj, this.scene, this.physics);
          streamer.update(obj.position.x, obj.position.z, 9);
          this.streamers.push(streamer);
        } else {
          this.terrains.push(obj);
          this.mountTerrainBodies(obj);
        }
      } else if (isWaterVolumeObject(obj)) {
        this.waterVolumes.push(obj);
        const body = this.physics.getBody(obj.id);
        if (body) body.isTrigger = true;
      }
      if (obj.type === 'constraint' && obj.constraint) {
        const def = normalizeConstraint(obj.constraint);
        if (!def || !def.attachment0 || !def.attachment1) continue;
        const constraint: PhysicsConstraint = {
          id: `joint_${obj.id}`,
          kind: def.kind,
          bodyAId: def.attachment0,
          bodyBId: def.attachment1,
          stiffness: def.stiffness,
          damping: def.damping,
          restLength: def.restLength,
          axis: def.axis,
          anchor: null
        };
        this.physics.addConstraint(constraint);
        this.constraintIds.push(constraint.id);
      }
      if (obj.type === 'particle' && obj.particle) {
        this.emitters.push(new ParticleEmitter(obj, normalizeParticle(obj.particle), this.scene));
      }
      if (obj.type === 'vehicle_seat') {
        const body = this.physics.getBody(obj.id);
        if (body && body.type === 'dynamic') {
          this.vehicles.set(obj.id, new RaycastVehicle(body));
        }
      }
    }
    this.scene.traverse((child) => {
      if (child.userData?.studioHelper === true) child.visible = false;
    });
  }

  /** Streams open-world terrain chunks around the active player position. */
  updateStreamingFocus(worldX: number, worldZ: number): void {
    for (const streamer of this.streamers) {
      streamer.update(worldX, worldZ, 2);
    }
  }

  public registerVehicle(body: RigidBody, config?: RaycastVehicleConfig): RaycastVehicle {
    const vehicle = new RaycastVehicle(body, config);
    this.vehicles.set(body.id, vehicle);
    return vehicle;
  }

  public getVehicle(id: string): RaycastVehicle | undefined {
    return this.vehicles.get(id);
  }

  private mountTerrainBodies(obj: StudioObject): void {
    for (const body of buildTerrainBodies(obj)) {
      if (this.physics.getBody(body.id)) {
        this.bodyIds.push(body.id);
        continue;
      }
      this.physics.addBody(body);
      this.bodyIds.push(body.id);
    }
  }

  /** Rebuilds static colliders for a single Terrain object after a live Lua edit. */
  rebuildTerrain(obj: StudioObject): void {
    const prefix = `terrain_${obj.id}_`;
    this.bodyIds = this.bodyIds.filter((id) => {
      if (id.startsWith(prefix)) {
        this.physics.removeBody(id);
        return false;
      }
      return true;
    });
    const idx = this.terrains.findIndex((t) => t.id === obj.id);
    if (idx >= 0) this.terrains[idx] = obj;
    else this.terrains.push(obj);
    this.mountTerrainBodies(obj);
  }

  /** Elevates a spawn point above terrain ground/water if the spawn pad sits buried at y=0. */
  resolveSafeSpawnPosition(pos: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    const sample = this.sampleAt(pos.x, pos.y, pos.z);
    if (!sample || !sample.inBounds) return pos;
    const minSafeY = Math.max(sample.groundY, sample.waterY ?? sample.groundY) + 0.8;
    if (pos.y < minSafeY) {
      return { x: pos.x, y: minSafeY, z: pos.z };
    }
    return pos;
  }

  /** Samples ground height, water height, and surface material at world (x, y, z). */
  sampleAt(worldX: number, worldY: number, worldZ: number): TerrainWorldSample | null {
    for (const vol of this.waterVolumes) {
      const hx = Math.abs(vol.scale.x) * 0.5;
      const hy = Math.abs(vol.scale.y) * 0.5;
      const hz = Math.abs(vol.scale.z) * 0.5;
      if (
        Math.abs(worldX - vol.position.x) <= hx &&
        Math.abs(worldZ - vol.position.z) <= hz &&
        worldY >= vol.position.y - hy - 1.0 &&
        worldY <= vol.position.y + hy + 0.5
      ) {
        const floorY = vol.position.y - hy;
        const waterY = vol.position.y + hy;
        return {
          inBounds: true,
          groundY: floorY,
          waterY,
          waterDepth: waterY - floorY,
          material: 'water',
          submergedDepth: Math.max(0, waterY - worldY)
        };
      }
    }
    for (const streamer of this.streamers) {
      const sample = streamer.sampleAt(worldX, worldY, worldZ);
      if (sample?.inBounds) return sample;
    }
    for (const terrain of this.terrains) {
      const sample = sampleTerrainWorld(terrain, worldX, worldZ, worldY);
      if (sample.inBounds) return sample;
    }
    return null;
  }

  /** Applies Archimedes water buoyancy, active swimming (Space), mud wading, and lava updraft. */
  applyPlayerSurfacePhysics(
    target: SurfacePhysicsTarget,
    dt: number,
    options?: { swimUp?: boolean }
  ): TerrainWorldSample | null {
    if ((this.terrains.length === 0 && this.streamers.length === 0 && this.waterVolumes.length === 0) || dt <= 0) {
      return null;
    }
    const pos = target.getPosition();
    const sample = this.sampleAt(pos.x, pos.y, pos.z);
    if (!sample) return null;

    const vel = target.getVelocity();
    if (sample.submergedDepth > 0.05 && sample.waterY !== null) {
      const horizDamp = Math.max(0.72, 1 - dt * 3.5);
      let nextVy: number;
      if (options?.swimUp) {
        nextVy = Math.min(7.5, Math.max(vel.y + 22 * dt, 5.4));
      } else {
        const floatY = sample.waterY - 0.28;
        const depthError = Math.max(-0.6, Math.min(1.8, floatY - pos.y));
        const liftAccel = 18.0 + depthError * 22.0 - vel.y * 5.8;
        nextVy = Math.max(-6, Math.min(7, vel.y + liftAccel * dt));
      }
      target.setVelocity({ x: vel.x * horizDamp, y: nextVy, z: vel.z * horizDamp });
    } else if (Math.abs(pos.y - sample.groundY) < 1.8) {
      if (sample.material === 'mud') {
        target.setVelocity({ x: vel.x * 0.85, y: vel.y, z: vel.z * 0.85 });
      } else if (sample.material === 'lava') {
        target.setVelocity({ x: vel.x, y: Math.max(vel.y, 11), z: vel.z });
      }
    }
    return sample;
  }

  update(dt: number): void {
    for (const emitter of this.emitters) emitter.update(dt);
    if (dt > 0) {
      this.waterTime += dt;
      animateTerrainWater(this.scene, this.waterTime);
      animateSceneLights(this.scene, this.waterTime);
      for (const vehicle of this.vehicles.values()) {
        vehicle.step(this.physics, dt);
      }
    }
    if ((this.terrains.length > 0 || this.streamers.length > 0 || this.waterVolumes.length > 0) && dt > 0) {
      for (const body of this.physics.getAllBodies()) {
        if (body.type !== 'dynamic' || body.id === 'playtest_player') continue;
        this.applyPlayerSurfacePhysics(
          {
            getPosition: () => body.position,
            getVelocity: () => body.velocity,
            setVelocity: (v) => body.setVelocity(v.x, v.y, v.z)
          },
          dt
        );
      }
    }
  }

  get mountedCount(): number {
    return this.bodyIds.length + this.constraintIds.length + this.emitters.length + this.streamers.length;
  }

  get emitterCount(): number {
    return this.emitters.length;
  }

  get streamerCount(): number {
    return this.streamers.length;
  }

  private unmount(): void {
    for (const id of this.bodyIds) this.physics.removeBody(id);
    for (const id of this.constraintIds) this.physics.removeConstraint(id);
    for (const emitter of this.emitters) emitter.dispose();
    for (const streamer of this.streamers) streamer.dispose();
    this.bodyIds = [];
    this.constraintIds = [];
    this.emitters = [];
    this.terrains = [];
    this.streamers = [];
    this.waterVolumes = [];
    this.vehicles.clear();
  }

  dispose(): void {
    this.unmount();
  }
}
