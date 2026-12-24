// Benchmark cases for Rust WASM Kernel R2-R4 (terrain mesh & colliders,
// persistent spatial hash broadphase & batched raycast, zero-copy particles).

import * as THREE from 'three';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { solveVelocityContactsWasm } from '../src/engine/physics/wasmSolver';
import { ReplicationChannel, type TransformSample } from '../src/engine/multiplayer/replication';
import {
  reconcileMovementBatch,
  reconcileMovementBatchTypeScript,
  type ReconcileStepInput
} from '../src/engine/multiplayer/wasmReplication';
import { bakeLightmap, packLightmapAtlas, type LightmapChart } from '../src/engine/rendering/lightmapBaker';
import { bakeLightmapTypeScript } from '../src/engine/rendering/lightmapBakerTs';
import { normalizeParticle } from '../src/engine/studio/advancedTypes';
import { createTerrainData, decodeTerrainGrid } from '../src/engine/terrain/data/codec';
import { buildTerrainGeometry, buildTerrainGeometryTypeScript } from '../src/engine/terrain/meshing/geometry';
import { buildTerrainRectsTypeScript, MAX_TERRAIN_BODIES } from '../src/engine/terrain/collision/bodies';
import { buildTerrainCollidersWasm } from '../src/engine/terrain/compute/mesh';
import { ParticleEmitter } from '../src/engine/studio/particleSystem';
import type { StudioObject } from '../src/engine/studio/types';

export type BenchmarkRecorder = (name: string, kernelMs: number, typescriptMs: number, note: string) => void;
export type BenchmarkTimer = (run: () => void, iterations: number) => number;

export function runR2R4Benchmarks(timeMs: BenchmarkTimer, record: BenchmarkRecorder): void {
  // R2: Voxel terrain meshing (64x64 rolling hills — exposed-face and greedy)
  const terrain64 = createTerrainData(64, 64);
  const grid64 = decodeTerrainGrid(terrain64)!;

  record(
    'build_terrain_mesh exposed (64x64)',
    timeMs(() => { buildTerrainGeometry(terrain64, { greedy: false, useKernel: true }); }, 20),
    timeMs(() => { buildTerrainGeometryTypeScript(terrain64, { greedy: false }); }, 20),
    'per sculpt stroke'
  );

  record(
    'build_terrain_mesh greedy (64x64)',
    timeMs(() => { buildTerrainGeometry(terrain64, { greedy: true, useKernel: true }); }, 30),
    timeMs(() => { buildTerrainGeometryTypeScript(terrain64, { greedy: true }); }, 30),
    'greedy merge, cuts tris'
  );

  record(
    'build_terrain_colliders (64x64)',
    timeMs(() => { buildTerrainCollidersWasm(grid64, MAX_TERRAIN_BODIES); }, 100),
    timeMs(() => { buildTerrainRectsTypeScript(grid64, MAX_TERRAIN_BODIES); }, 100),
    'zero-HashMap scanline merge'
  );

  // R3: Persistent broadphase step (1,000 static + 30 dynamic bodies)
  const makeWorld = (useWasm: boolean) => {
    const w = new PhysicsWorld();
    w.useWasmBroadphase = useWasm;
    for (let i = 0; i < 1000; i++) {
      w.addBody(new RigidBody({
        id: `s${i}`, type: 'static',
        position: { x: (i % 40) * 10 - 200, y: 0, z: Math.floor(i / 40) * 10 - 125 },
        shape: { type: 'box', halfExtents: { x: 2, y: 1, z: 2 } }
      }));
    }
    for (let i = 0; i < 30; i++) {
      w.addBody(new RigidBody({
        id: `d${i}`, type: 'dynamic',
        position: { x: (i % 10) * 15 - 70, y: 3, z: Math.floor(i / 10) * 15 - 15 },
        velocity: { x: 2, y: 0, z: -1.5 },
        shape: { type: 'sphere', radius: 0.6 }
      }));
    }
    return w;
  };

  const wKernel = makeWorld(true);
  const wTs = makeWorld(false);
  // Warm initial static upload once, then time incremental per-frame broadphase + step
  wKernel.step(1 / 60);
  wTs.step(1 / 60);
  const resetDyn = (w: PhysicsWorld) => {
    for (let i = 0; i < 30; i++) {
      const b = w.getBody(`d${i}`)!;
      b.setPosition((i % 10) * 15 - 70, 3, Math.floor(i / 10) * 15 - 15);
      b.setVelocity(2, 0, -1.5);
    }
  };
  record(
    'bp_pairs + step (1000s+30d)',
    timeMs(() => { resetDyn(wKernel); wKernel.step(1 / 60); }, 200),
    timeMs(() => { resetDyn(wTs); wTs.step(1 / 60); }, 200),
    'persistent incremental grid'
  );

  // R3: Batched raycast (30 rays across 1,030 bodies)
  const rays = Array.from({ length: 30 }, (_, i) => ({
    origin: { x: (i % 10) * 18 - 80, y: 15, z: Math.floor(i / 10) * 20 - 20 },
    direction: { x: 0.15, y: -1, z: 0.1 },
    maxDistance: 80
  }));
  record(
    'bp_raycast_batch (30 rays / 1030b)',
    timeMs(() => { wKernel.raycastBatch(rays); }, 300),
    timeMs(() => { wTs.raycastBatch(rays); }, 300),
    '1 call for all probes/LoS'
  );
  wKernel.clear();
  wTs.clear();

  // R4: Zero-copy SoA particles (2,000 particles per emitter)
  const def = { ...normalizeParticle({}), rate: 400, lifetime: 5, speed: 6, gravity: -9.8, spread: 2 };
  const obj: StudioObject = {
    id: 'p_bench', name: 'P', type: 'particle',
    position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 }, color: '#ffb347', particle: def
  };
  const sWasm = new THREE.Scene();
  const sTs = new THREE.Scene();
  const eWasm = new ParticleEmitter(obj, def, sWasm, true);
  const eTs = new ParticleEmitter(obj, def, sTs, false);
  // Fill all 2,000 slots so every slot is active
  for (let i = 0; i < 60; i++) { eWasm.update(0.1); eTs.update(0.1); }

  record(
    'step_particles (2000 active)',
    timeMs(() => { eWasm.update(0.016); }, 1000),
    timeMs(() => { eTs.update(0.016); }, 1000),
    'zero-copy SoA per frame'
  );
  eWasm.dispose();
  eTs.dispose();

  // R5a: Lightmap baker (16 charts, 64x64 atlas, 12 AO samples, 24 occluder AABBs)
  const charts: LightmapChart[] = Array.from({ length: 16 }, (_, i) => ({
    origin: { x: (i % 4) * 6 - 12, y: 0, z: Math.floor(i / 4) * 6 - 12 },
    uAxis: { x: 5, y: 0, z: 0 },
    vAxis: { x: 0, y: 0, z: 5 },
    normal: { x: 0, y: 1, z: 0 },
    width: 14,
    height: 14
  }));
  const occluders = Array.from({ length: 24 }, (_, i) => ({
    min: { x: (i % 6) * 4 - 10, y: 0.5, z: Math.floor(i / 6) * 4 - 8 },
    max: { x: (i % 6) * 4 - 8.5, y: 4, z: Math.floor(i / 6) * 4 - 6.5 }
  }));
  const lighting = {
    sunDirection: { x: 0.4, y: 1, z: 0.3 },
    sunColor: [0.8, 0.75, 0.65] as [number, number, number],
    ambientColor: [0.2, 0.25, 0.3] as [number, number, number],
    aoSamples: 12,
    aoRadius: 6
  };
  const { rects } = packLightmapAtlas(charts.map((c) => c.width), charts.map((c) => c.height), 64, 1, true);
  record(
    'bake_lightmap (64x64, 12 AO rays)',
    timeMs(() => { bakeLightmap(charts, rects, occluders, lighting, 64, true); }, 8),
    timeMs(() => { bakeLightmapTypeScript(charts, rects, occluders, lighting, 64); }, 8),
    'author-time AO + sun shadow bake'
  );

  // R5b: Batched iterative contact velocity solver (64 contacts, 4 passes)
  const pileBodies = Array.from({ length: 32 }, (_, i) => new RigidBody({
    id: `p${i}`, type: 'dynamic', position: { x: 0, y: i, z: 0 },
    velocity: { x: 1, y: -2, z: 0.5 }, shape: { type: 'sphere', radius: 0.5 }
  }));
  const manifolds = Array.from({ length: 64 }, (_, i) => ({
    bodyA: pileBodies[i % 32],
    bodyB: pileBodies[(i + 1) % 32],
    normal: { x: 0, y: 1, z: 0 },
    depth: 0.05,
    contactPoint: { x: 0, y: 0, z: 0 }
  }));
  const dummyWorld = new PhysicsWorld();
  dummyWorld.useWasmBroadphase = false;
  dummyWorld.positionIterations = 0;
  const resetVel = () => {
    for (let i = 0; i < 32; i++) pileBodies[i].setVelocity(1, -2 - (i % 3), 0.5);
  };
  record(
    'solve_velocity_contacts (64m x 4p)',
    timeMs(() => { resetVel(); solveVelocityContactsWasm(manifolds, 4, 0.75); }, 500),
    timeMs(() => { resetVel(); dummyWorld.solveManifolds(manifolds); }, 500),
    '4 velocity passes per substep'
  );

  // R6a: Transform-delta quantization & change filter (256 replicated objects)
  const samples256: TransformSample[] = Array.from({ length: 256 }, (_, i) => ({
    id: `rep_${i}`,
    x: i * 1.13,
    y: 2.0,
    z: i * -0.87,
    ry: (i * 0.1) % 6.28
  }));
  const chKernel = new ReplicationChannel({ useKernel: true });
  const chTs = new ReplicationChannel({ useKernel: false });
  chKernel.publish(1, samples256, 'owner');
  chTs.publish(1, samples256, 'owner');
  let tick = 2;
  const nudge = () => {
    tick += 1;
    for (let i = 0; i < 256; i += 16) samples256[i].x += 0.05;
  };
  record(
    'filter_transform_deltas (256 objs)',
    timeMs(() => { nudge(); chKernel.publish(tick, samples256, 'owner'); }, 400),
    timeMs(() => { nudge(); chTs.publish(tick, samples256, 'owner'); }, 400),
    '10 Hz delta quantize & filter'
  );

  // R6b: Authoritative movement reconciliation batch (128 reports)
  const moveBatch: ReconcileStepInput[] = Array.from({ length: 128 }, (_, i) => ({
    previous: { x: i, y: 1, z: i },
    reported: { x: i + (i % 5 === 0 ? 8 : 0.4), y: 1, z: i + 0.3 },
    elapsedMs: 100
  }));
  record(
    'reconcile_movement_batch (128 steps)',
    timeMs(() => { reconcileMovementBatch(moveBatch, undefined, true); }, 500),
    timeMs(() => { reconcileMovementBatchTypeScript(moveBatch); }, 500),
    'movement authority envelope'
  );
}
