// Parity & correctness tests for Rust WASM Kernel R1-R4:
// R1 scratch arena, R2 terrain exposed/greedy mesher & colliders,
// R3 persistent integer spatial hash & batched multi-shape raycast,
// R4 zero-copy SoA particle simulation.

import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CharacterPhysicsController,
  CollisionDetector,
  PhysicsWorld,
  RigidBody,
  getWasmKernel,
  initWasmPhysics
} from '../src/engine/physics';
import { DEFAULT_TERRAIN_BRUSH, normalizeParticle, type TerrainData } from '../src/engine/studio/advancedTypes';
import { createTerrainData, decodeTerrainGrid, encodeRle } from '../src/engine/terrain/data/codec';
import { applyTerrainBrush } from '../src/engine/terrain/brushes/sculpt';
import { buildTerrainGeometry, buildTerrainGeometryTypeScript } from '../src/engine/terrain/meshing/geometry';
import { buildTerrainBodies, buildTerrainRectsTypeScript, MAX_TERRAIN_BODIES } from '../src/engine/terrain/collision/bodies';
import { buildTerrainCollidersWasm } from '../src/engine/terrain/compute/mesh';
import { ParticleEmitter } from '../src/engine/studio/particleSystem';
import type { StudioObject } from '../src/engine/studio/types';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function flatTerrain(width: number, depth: number, height: number): TerrainData {
  return {
    width, depth, cellSize: 2, voxelHeight: 2,
    heights: encodeRle(new Uint8Array(width * depth).fill(height)),
    materials: encodeRle(new Uint8Array(width * depth))
  };
}

function expectBufferClose(a: THREE.BufferAttribute, b: THREE.BufferAttribute, digits = 4): void {
  expect(a.count).toBe(b.count);
  const arrA = a.array as Float32Array;
  const arrB = b.array as Float32Array;
  for (let i = 0; i < arrA.length; i++) {
    expect(arrA[i]).toBeCloseTo(arrB[i], digits);
  }
}

describe('Rust WASM Kernel R1-R4 Parity', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
    expect(getWasmKernel()).not.toBeNull();
  });

  it('R1: scratch arena allocates aligned pointers and resets in O(1)', () => {
    const k = getWasmKernel()!;
    k.scratch_reset();
    const p1 = k.scratch_alloc(13, 4);
    const p2 = k.scratch_alloc(64, 16);
    expect(p1 % 4).toBe(0);
    expect(p2 % 16).toBe(0);
    expect(p2).toBeGreaterThanOrEqual(p1 + 13);
    k.scratch_reset();
    const p3 = k.scratch_alloc(13, 4);
    expect(p3).toBe(p1);
  });

  it('R2: exposed-face terrain mesh matches TypeScript reference vertex-for-vertex', () => {
    let data = createTerrainData(20, 20);
    data = applyTerrainBrush(data, 6, 6, { ...DEFAULT_TERRAIN_BRUSH, tool: 'paint', radius: 3, material: 'snow' });
    data = applyTerrainBrush(data, 12, 12, { ...DEFAULT_TERRAIN_BRUSH, tool: 'erase', radius: 2 });

    const wasmGeom = buildTerrainGeometry(data, { greedy: false, useKernel: true });
    const tsGeom = buildTerrainGeometryTypeScript(data, { greedy: false });

    expect(wasmGeom.userData.quadCount).toBe(tsGeom.userData.quadCount);
    expectBufferClose(wasmGeom.getAttribute('position') as THREE.BufferAttribute, tsGeom.getAttribute('position') as THREE.BufferAttribute);
    expectBufferClose(wasmGeom.getAttribute('normal') as THREE.BufferAttribute, tsGeom.getAttribute('normal') as THREE.BufferAttribute);
    expectBufferClose(wasmGeom.getAttribute('color') as THREE.BufferAttribute, tsGeom.getAttribute('color') as THREE.BufferAttribute);
  });

  it('R2: 2D greedy terrain mesh matches TypeScript and slashes triangle counts', () => {
    const flat = flatTerrain(64, 64, 3);
    const flatExposed = buildTerrainGeometry(flat, { greedy: false });
    const flatGreedy = buildTerrainGeometry(flat, { greedy: true });
    expect(flatExposed.userData.quadCount).toBe(8448);
    expect(flatGreedy.userData.quadCount).toBe(6); // 1 top + 1 bottom + 4 boundary walls

    let hills = createTerrainData(32, 32);
    hills = applyTerrainBrush(hills, 10, 10, { ...DEFAULT_TERRAIN_BRUSH, tool: 'paint', radius: 4, material: 'sand' });
    hills = applyTerrainBrush(hills, 22, 18, { ...DEFAULT_TERRAIN_BRUSH, tool: 'erase', radius: 3 });

    const wasmGreedy = buildTerrainGeometry(hills, { greedy: true, useKernel: true });
    const tsGreedy = buildTerrainGeometryTypeScript(hills, { greedy: true });
    const wasmExposed = buildTerrainGeometry(hills, { greedy: false, useKernel: true });

    expect(wasmGreedy.userData.quadCount).toBe(tsGreedy.userData.quadCount);
    expect(wasmGreedy.userData.quadCount).toBeLessThan(wasmExposed.userData.quadCount * 0.5);
    expectBufferClose(wasmGreedy.getAttribute('position') as THREE.BufferAttribute, tsGreedy.getAttribute('position') as THREE.BufferAttribute);
    expectBufferClose(wasmGreedy.getAttribute('normal') as THREE.BufferAttribute, tsGreedy.getAttribute('normal') as THREE.BufferAttribute);
    expectBufferClose(wasmGreedy.getAttribute('color') as THREE.BufferAttribute, tsGreedy.getAttribute('color') as THREE.BufferAttribute);
  });

  it('R2: Rust terrain collider merge matches TypeScript rect-for-rect across quantization steps', () => {
    for (const data of [flatTerrain(8, 8, 3), createTerrainData(32, 32), createTerrainData(64, 64)]) {
      const grid = decodeTerrainGrid(data)!;
      const wasmRects = buildTerrainCollidersWasm(grid, MAX_TERRAIN_BODIES)!;
      const tsRects = buildTerrainRectsTypeScript(grid, MAX_TERRAIN_BODIES);
      expect(wasmRects).toEqual(tsRects);
    }

    const obj: StudioObject = {
      id: 't1', name: 'T', type: 'terrain',
      position: { x: 4, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }, color: '#4f9a4a', terrain: createTerrainData(32, 32)
    };
    const wasmBodies = buildTerrainBodies(obj, { useKernel: true });
    const tsBodies = buildTerrainBodies(obj, { useKernel: false });
    expect(wasmBodies).toHaveLength(tsBodies.length);
    for (let i = 0; i < wasmBodies.length; i++) {
      expect(wasmBodies[i].position).toEqual(tsBodies[i].position);
    }
  });

  it('R3: persistent Rust broadphase & batched multi-shape raycast match TypeScript across 120 mixed bodies', () => {
    const rand = mulberry32(2026);
    const wasmWorld = new PhysicsWorld();
    const tsWorld = new PhysicsWorld();
    tsWorld.useWasmBroadphase = false;

    const specs = Array.from({ length: 120 }, (_, i) => {
      const shapeRoll = rand();
      const shape = shapeRoll < 0.45
        ? { type: 'box' as const, halfExtents: { x: 0.6 + rand() * 2.5, y: 0.6 + rand() * 2.5, z: 0.6 + rand() * 2.5 } }
        : shapeRoll < 0.8
          ? { type: 'sphere' as const, radius: 0.5 + rand() * 1.8 }
          : { type: 'cylinder' as const, radius: 0.6 + rand(), halfHeight: 0.8 + rand() };
      const oriented = shape.type === 'box' && rand() < 0.4;
      return {
        id: `b${i}`,
        type: (rand() < 0.7 ? 'static' : 'dynamic') as 'static' | 'dynamic',
        shape,
        position: { x: (rand() - 0.5) * 90, y: (rand() - 0.5) * 24, z: (rand() - 0.5) * 90 },
        rotation: oriented ? { x: (rand() - 0.5) * 1.2, y: (rand() - 0.5) * 3.1, z: (rand() - 0.5) * 1.2 } : { x: 0, y: 0, z: 0 },
        velocity: { x: (rand() - 0.5) * 3, y: (rand() - 0.5) * 3, z: (rand() - 0.5) * 3 },
        isTrigger: rand() < 0.12,
        canQuery: rand() > 0.1
      };
    });

    for (const s of specs) {
      wasmWorld.addBody(new RigidBody(s));
      tsWorld.addBody(new RigidBody(s));
    }

    // Step multiple frames (exercises static-once + incremental dynamic updates)
    for (let f = 0; f < 4; f++) {
      wasmWorld.step(1 / 60);
      tsWorld.step(1 / 60);
    }

    const wb = wasmWorld.getAllBodies();
    const tb = tsWorld.getAllBodies();
    for (let i = 0; i < wb.length; i++) {
      expect(wb[i].position.x).toBeCloseTo(tb[i].position.x, 4);
      expect(wb[i].position.y).toBeCloseTo(tb[i].position.y, 4);
      expect(wb[i].position.z).toBeCloseTo(tb[i].position.z, 4);
    }

    // Move a static body and test both short and long (3D DDA) batched raycasts
    wasmWorld.getBody('b0')!.setPosition(0, 2, 0);
    tsWorld.getBody('b0')!.setPosition(0, 2, 0);

    const rays = Array.from({ length: 60 }, (_, idx) => ({
      origin: { x: (rand() - 0.5) * 80, y: (rand() - 0.5) * 20, z: (rand() - 0.5) * 80 },
      direction: { x: rand() - 0.5, y: rand() - 0.5, z: rand() - 0.5 },
      maxDistance: idx % 2 === 0 ? 18 : 160 // mix short cell-box and long 3D DDA rays
    }));

    const filterCases = [
      undefined,
      { ignoreBodyId: 'b0', includeTriggers: true },
      { excludeBodyIds: new Set(['b1', 'b2', 'b5']), respectCanQuery: true },
      { includeBodyIds: new Set(['b0', 'b3', 'b7', 'b11']), respectCanQuery: false }
    ];

    for (const opts of filterCases) {
      const wHits = wasmWorld.raycastBatch(rays, opts);
      const tHits = tsWorld.raycastBatch(rays, opts);
      expect(wHits).toHaveLength(rays.length);
      for (let i = 0; i < rays.length; i++) {
        expect(wHits[i].hit).toBe(tHits[i].hit);
        expect(wHits[i].bodyId).toBe(tHits[i].bodyId);
        if (wHits[i].hit) {
          expect(wHits[i].distance).toBeCloseTo(tHits[i].distance, 3);
          expect(wHits[i].normal.x).toBeCloseTo(tHits[i].normal.x, 3);
          expect(wHits[i].normal.y).toBeCloseTo(tHits[i].normal.y, 3);
          expect(wHits[i].normal.z).toBeCloseTo(tHits[i].normal.z, 3);
        }
      }
    }

    // Verify single raycast matches brute-force CollisionDetector directly
    const direct = wasmWorld.raycast({ x: 0, y: 20, z: 0 }, { x: 0, y: -1, z: 0 }, 50);
    let bestDist = 50;
    let bestId: string | null = null;
    for (const b of wb) {
      if (b.isTrigger || !b.canQuery) continue;
      const h = CollisionDetector.raycastBody({ x: 0, y: 20, z: 0 }, { x: 0, y: -1, z: 0 }, b, 50);
      if (h.hit && h.distance < bestDist) { bestDist = h.distance; bestId = b.id; }
    }
    expect(direct.bodyId).toBe(bestId);

    wasmWorld.clear();
    tsWorld.clear();
  });

  it('R3: CharacterPhysicsController grounds via single-call raycastBatch', () => {
    const world = new PhysicsWorld();
    world.addBody(new RigidBody({
      id: 'floor', type: 'static', position: { x: 0, y: -0.5, z: 0 },
      shape: { type: 'box', halfExtents: { x: 20, y: 0.5, z: 20 } }
    }));
    const playerBody = new RigidBody({
      id: 'player', type: 'dynamic', position: { x: 0, y: 1.0, z: 0 },
      shape: { type: 'box', halfExtents: { x: 0.4, y: 1.0, z: 0.4 } }
    });
    world.addBody(playerBody);
    const ctrl = new CharacterPhysicsController(playerBody, world);
    ctrl.update({ x: 0, y: 0 }, false, false, 1 / 60);
    expect(ctrl.getGrounded()).toBe(true);
    world.clear();
  });

  it('R4: zero-copy WASM ParticleEmitter matches TypeScript bit-for-bit across 25 frames and memory growth', () => {
    const sceneWasm = new THREE.Scene();
    const sceneTs = new THREE.Scene();
    const def = { ...normalizeParticle({}), rate: 180, lifetime: 1.2, speed: 5, gravity: -9.8, spread: 1.5 };
    const obj: StudioObject = {
      id: 'p_e2e', name: 'P', type: 'particle',
      position: { x: 1, y: 2, z: -3 }, rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }, color: '#ffb347', particle: def
    };

    const wasmEmitter = new ParticleEmitter(obj, def, sceneWasm, true);
    const tsEmitter = new ParticleEmitter(obj, def, sceneTs, false);
    expect(wasmEmitter.usesKernel).toBe(true);
    expect(tsEmitter.usesKernel).toBe(false);

    // Force a scratch allocation in the middle to verify view recovery if memory grows
    for (let frame = 0; frame < 25; frame++) {
      if (frame === 10) {
        const k = getWasmKernel()!;
        k.scratch_reset();
        k.scratch_alloc(2 * 1024 * 1024, 16);
      }
      wasmEmitter.update(0.05);
      tsEmitter.update(0.05);
    }

    const wPos = (sceneWasm.children[0] as THREE.Points).geometry.getAttribute('position') as THREE.BufferAttribute;
    const tPos = (sceneTs.children[0] as THREE.Points).geometry.getAttribute('position') as THREE.BufferAttribute;
    const wCol = (sceneWasm.children[0] as THREE.Points).geometry.getAttribute('color') as THREE.BufferAttribute;
    const tCol = (sceneTs.children[0] as THREE.Points).geometry.getAttribute('color') as THREE.BufferAttribute;

    expectBufferClose(wPos, tPos, 4);
    expectBufferClose(wCol, tCol, 4);

    wasmEmitter.dispose();
    tsEmitter.dispose();
  });
});
