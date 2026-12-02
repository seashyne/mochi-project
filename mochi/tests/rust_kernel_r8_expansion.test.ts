// R8 Rust Core CPU Engine parity & benchmark verification:
// - Zero-HashBrown `simplify_mesh` (FlatTripleMap)
// - Batched `solve_constraints` (weld, hinge, spring, rope, rod)
// - Fused `smooth_nav_path` (4-sample LoS string-pulling + collinear cleanup)
// - Live cached `sampleClipTracks` (WeakMap SoA batch animation)
// - Native Tauri Rayon compute bridge dispatch & web WASM fallback

import { describe, it, expect, beforeAll } from 'vitest';
import { performance } from 'node:perf_hooks';
import { initWasmPhysics } from '../src/engine/physics/wasmPhysics';
import { RigidBody } from '../src/engine/physics/body';
import { ConstraintSolver, type PhysicsConstraint } from '../src/engine/physics/constraints';
import { NavGrid } from '../src/engine/navigation/navGrid';
import { findPath } from '../src/engine/navigation/astar';
import {
  simplifyCollinear,
  smoothPath,
  smoothPathTypeScript,
  smoothWorldPath
} from '../src/engine/navigation/pathSmoothing';
import {
  simplifyMesh,
  simplifyMeshTypeScript
} from '../src/engine/assets/meshSimplification';
import type { AnimationTrack } from '../src/engine/animation/clip';
import { sampleClipTracks, sampleTrack } from '../src/engine/animation/sampling';

function buildGridMesh(side: number): { positions: Float32Array; indices: Uint32Array } {
  const verts = side * side;
  const positions = new Float32Array(verts * 3);
  for (let z = 0; z < side; z += 1) {
    for (let x = 0; x < side; x += 1) {
      const i = (z * side + x) * 3;
      positions[i] = x * 0.25;
      positions[i + 1] = Math.sin(x * 0.2) * Math.cos(z * 0.2) * 0.5;
      positions[i + 2] = z * 0.25;
    }
  }
  const quads = (side - 1) * (side - 1);
  const indices = new Uint32Array(quads * 6);
  let k = 0;
  for (let z = 0; z < side - 1; z += 1) {
    for (let x = 0; x < side - 1; x += 1) {
      const i0 = z * side + x;
      const i1 = i0 + 1;
      const i2 = i0 + side;
      const i3 = i2 + 1;
      indices[k++] = i0; indices[k++] = i2; indices[k++] = i1;
      indices[k++] = i1; indices[k++] = i2; indices[k++] = i3;
    }
  }
  return { positions, indices };
}

function buildConstraintScenario(count: number): {
  bodies: Map<string, RigidBody>;
  constraints: PhysicsConstraint[];
} {
  const kinds: PhysicsConstraint['kind'][] = ['weld', 'hinge', 'spring', 'rope', 'rod'];
  const bodies = new Map<string, RigidBody>();
  for (let i = 0; i <= count; i += 1) {
    const body = new RigidBody({
      id: `b_${i}`,
      type: i === 0 ? 'static' : 'dynamic',
      position: { x: i * 1.4, y: (i % 3) * 0.3, z: (i % 5) * 0.2 },
      velocity: { x: (i % 4) - 1.5, y: -0.5 * (i % 3), z: 0.4 * ((i % 2) - 0.5) },
      mass: 1 + (i % 4) * 0.5,
      shape: { type: 'box', halfExtents: { x: 0.5, y: 0.5, z: 0.5 } }
    });
    bodies.set(body.id, body);
  }
  const constraints: PhysicsConstraint[] = [];
  for (let i = 0; i < count; i += 1) {
    const kind = kinds[i % kinds.length];
    constraints.push({
      id: `c_${i}`,
      kind,
      bodyAId: `b_${i}`,
      bodyBId: `b_${i + 1}`,
      stiffness: 0.65 + (i % 3) * 0.1,
      damping: 0.25,
      restLength: 1.0,
      axis: { x: 0, y: 1, z: 0 },
      anchor: kind === 'weld' || kind === 'hinge' ? (i % 2 === 0 ? { x: 1.0, y: 0, z: 0 } : null) : null
    });
  }
  return { bodies, constraints };
}

function buildObstacleGrid(size: number): NavGrid {
  const grid = new NavGrid({ width: size, height: size, cellSize: 1, originX: 0, originZ: 0 });
  for (let stripe = 6; stripe < size - 6; stripe += 12) {
    const gap = (stripe / 12) % 2 === 0 ? size - 4 : 3;
    for (let y = 0; y < size; y += 1) {
      if (Math.abs(y - gap) > 2) grid.setBlocked(stripe, y, true);
    }
  }
  return grid;
}

describe('R8 Rust Core CPU Engine Expansion', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
  });

  it('zero-HashBrown simplify_mesh matches TS bit-for-bit and beats TS on 12k triangles', () => {
    const { positions, indices } = buildGridMesh(79); // 78*78*2 = 12,168 triangles
    const input = {
      positions,
      indices,
      vertexCount: positions.length / 3,
      indexCount: indices.length,
      cellSize: 0.6
    };

    const wasmRes = simplifyMesh(input);
    const tsRes = simplifyMeshTypeScript(input);
    expect(wasmRes.vertexCount).toBe(tsRes.vertexCount);
    expect(wasmRes.indexCount).toBe(tsRes.indexCount);
    expect(Array.from(wasmRes.indices)).toEqual(Array.from(tsRes.indices));
    expect(Array.from(wasmRes.sources)).toEqual(Array.from(tsRes.sources));
    expect(Array.from(wasmRes.positions)).toEqual(Array.from(tsRes.positions));

    // Warmup
    simplifyMesh(input);
    simplifyMeshTypeScript(input);

    const t0 = performance.now();
    for (let i = 0; i < 8; i += 1) simplifyMesh(input);
    const wasmMs = (performance.now() - t0) / 8;

    const t1 = performance.now();
    for (let i = 0; i < 8; i += 1) simplifyMeshTypeScript(input);
    const tsMs = (performance.now() - t1) / 8;

    console.log(
      `[R8 BENCH] simplify_mesh (12k tris, zero-HashBrown): WASM=${wasmMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / wasmMs).toFixed(2)}x)`
    );
    expect(wasmMs).toBeLessThan(tsMs);
  });

  it('solve_constraints matches TS across all 5 joint kinds and captures weld/hinge anchors', () => {
    const scenWasm = buildConstraintScenario(64);
    const scenTs = buildConstraintScenario(64);

    const solverWasm = new ConstraintSolver();
    solverWasm.useKernel = true;
    const solverTs = new ConstraintSolver();
    solverTs.useKernel = false;

    for (const c of scenWasm.constraints) solverWasm.add(c);
    for (const c of scenTs.constraints) solverTs.add(c);

    for (let step = 0; step < 3; step += 1) {
      solverWasm.solve(scenWasm.bodies, 1 / 60, 6);
      solverTs.solve(scenTs.bodies, 1 / 60, 6);
    }

    for (let i = 0; i <= 64; i += 1) {
      const bw = scenWasm.bodies.get(`b_${i}`)!;
      const bt = scenTs.bodies.get(`b_${i}`)!;
      expect(bw.position.x).toBeCloseTo(bt.position.x, 4);
      expect(bw.position.y).toBeCloseTo(bt.position.y, 4);
      expect(bw.position.z).toBeCloseTo(bt.position.z, 4);
      expect(bw.velocity.x).toBeCloseTo(bt.velocity.x, 4);
      expect(bw.velocity.y).toBeCloseTo(bt.velocity.y, 4);
      expect(bw.velocity.z).toBeCloseTo(bt.velocity.z, 4);
    }

    for (let i = 0; i < 64; i += 1) {
      const cw = scenWasm.constraints[i];
      const ct = scenTs.constraints[i];
      if (ct.anchor) {
        expect(cw.anchor).not.toBeNull();
        expect(cw.anchor!.x).toBeCloseTo(ct.anchor.x, 4);
        expect(cw.anchor!.y).toBeCloseTo(ct.anchor.y, 4);
        expect(cw.anchor!.z).toBeCloseTo(ct.anchor.z, 4);
      }
    }

    const t0 = performance.now();
    for (let i = 0; i < 300; i += 1) solverWasm.solve(scenWasm.bodies, 1 / 60, 6);
    const wasmMs = (performance.now() - t0) / 300;

    const t1 = performance.now();
    for (let i = 0; i < 300; i += 1) solverTs.solve(scenTs.bodies, 1 / 60, 6);
    const tsMs = (performance.now() - t1) / 300;

    console.log(
      `[R8 BENCH] solve_constraints (64 joints x 6 iters): WASM=${wasmMs.toFixed(4)}ms vs TS=${tsMs.toFixed(4)}ms (${(tsMs / wasmMs).toFixed(2)}x)`
    );
    expect(wasmMs).toBeLessThan(tsMs);
  });

  it('smooth_nav_path matches TS string-pulling & collinear reduction bit-for-bit', () => {
    const grid = buildObstacleGrid(96);
    const raw = findPath(grid, { x: 1, y: 1 }, { x: 94, y: 94 });
    expect(raw).not.toBeNull();

    const wasmSmoothed = smoothPath(grid, raw!);
    const tsSmoothed = smoothPathTypeScript(grid, raw!);
    expect(wasmSmoothed).toEqual(tsSmoothed);

    const wasmWorld = smoothWorldPath(grid, raw);
    const tsWorld = simplifyCollinear(tsSmoothed).map((p) => grid.cellToWorld(p.x, p.y));
    expect(wasmWorld).toEqual(tsWorld);

    // Warmup
    smoothPath(grid, raw!);
    smoothPathTypeScript(grid, raw!);

    const t0 = performance.now();
    for (let i = 0; i < 20; i += 1) smoothPath(grid, raw!);
    const wasmMs = (performance.now() - t0) / 20;

    const t1 = performance.now();
    for (let i = 0; i < 20; i += 1) smoothPathTypeScript(grid, raw!);
    const tsMs = (performance.now() - t1) / 20;

    console.log(
      `[R8 BENCH] smooth_nav_path (96x96 maze, len=${raw!.length}): WASM=${wasmMs.toFixed(3)}ms vs TS=${tsMs.toFixed(3)}ms (${(tsMs / wasmMs).toFixed(2)}x)`
    );
    expect(wasmMs).toBeLessThan(tsMs);
  });

  it('sampleClipTracks matches sampleTrack across linear/step/bezier tracks and beats per-track TS', () => {
    const tracks: AnimationTrack[] = Array.from({ length: 64 }, (_, ti) => ({
      target: `bone_${ti}`,
      keyframes: [
        {
          time: 0,
          position: { x: ti * 0.1, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          easing: ti % 3 === 0 ? 'bezier' : ti % 3 === 1 ? 'step' : 'linear',
          ease: [0.25, 0.1, 0.25, 1]
        },
        {
          time: 0.5,
          position: { x: ti * 0.1 + 1, y: 2, z: -1 },
          rotation: { x: 0.5, y: 1.0, z: -0.25 },
          easing: 'bezier',
          ease: [0.42, 0, 0.58, 1]
        },
        {
          time: 1.0,
          position: { x: ti * 0.1, y: 0, z: 1 },
          rotation: { x: 0, y: 2.0, z: 0 }
        }
      ]
    }));

    for (const t of [0, 0.23, 0.5, 0.77, 1.0]) {
      const batchOut = sampleClipTracks(tracks, t);
      for (let i = 0; i < tracks.length; i += 1) {
        const ref = sampleTrack(tracks[i], t);
        expect(batchOut[i].position!.x).toBeCloseTo(ref.position!.x, 4);
        expect(batchOut[i].position!.y).toBeCloseTo(ref.position!.y, 4);
        expect(batchOut[i].position!.z).toBeCloseTo(ref.position!.z, 4);
        expect(batchOut[i].rotation!.x).toBeCloseTo(ref.rotation!.x, 4);
        expect(batchOut[i].rotation!.y).toBeCloseTo(ref.rotation!.y, 4);
        expect(batchOut[i].rotation!.z).toBeCloseTo(ref.rotation!.z, 4);
        expect(batchOut[i].scale).toBeUndefined();
      }
    }

    // Warmup cache
    sampleClipTracks(tracks, 0.37);

    const t0 = performance.now();
    for (let i = 0; i < 200; i += 1) sampleClipTracks(tracks, (i % 100) / 100);
    const wasmMs = (performance.now() - t0) / 200;

    const t1 = performance.now();
    for (let i = 0; i < 200; i += 1) {
      const tm = (i % 100) / 100;
      for (let k = 0; k < tracks.length; k += 1) sampleTrack(tracks[k], tm);
    }
    const tsMs = (performance.now() - t1) / 200;

    console.log(
      `[R8 BENCH] sampleClipTracks (64 bones x 2 ch): WASM-batch=${wasmMs.toFixed(4)}ms vs TS-loop=${tsMs.toFixed(4)}ms (${(tsMs / wasmMs).toFixed(2)}x)`
    );
    expect(wasmMs).toBeLessThan(tsMs);
  });
});
