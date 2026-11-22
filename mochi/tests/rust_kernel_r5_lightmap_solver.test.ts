// Parity & correctness tests for Rust WASM Kernel R5 (UV2 lightmap atlas packer &
// hemisphere-AO/shadow baker, 15-axis SAT OBB narrowphase, batched contact velocity
// solver) plus M21-M26 Studio CodeMirror IntelliSense and Luau snippets.

import { beforeAll, describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { CompletionContext } from '@codemirror/autocomplete';
import {
  PhysicsWorld,
  RigidBody,
  getWasmKernel,
  initWasmPhysics,
  testObbObbWasm
} from '../src/engine/physics';
import { boxBoxObb, rotationMatrix } from '../src/engine/physics/oriented';
import {
  bakeLightmap,
  bakeLightmapAtlas,
  chartRectToUv2,
  packLightmapAtlas,
  type LightmapChart,
  type LightmapLightingConfig
} from '../src/engine/rendering/lightmapBaker';
import {
  bakeLightmapTypeScript,
  packLightmapAtlasTypeScript
} from '../src/engine/rendering/lightmapBakerTs';
import { mochiLuaCompletionSource } from '../src/components/studio/editor/luaCompletions';
import { EXTENDED_SNIPPETS, getExtendedSnippetCompletions } from '../src/components/studio/editor/luaSnippets';
import { checkLuaSyntax } from '../src/components/studio/editor/luaSyntaxChecker';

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

describe('Rust WASM Kernel R5 & M21-M26 Studio IntelliSense', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
    expect(getWasmKernel()).not.toBeNull();
  });

  it('R5a: UV2 lightmap atlas packer matches TypeScript and achieves high utilisation', () => {
    const widths = [30, 30, 14, 14, 14, 14, 14, 14, 14, 14];
    const heights = [30, 30, 14, 14, 14, 14, 14, 14, 14, 14];

    const wasmPack = packLightmapAtlas(widths, heights, 64, 1, true);
    const tsPack = packLightmapAtlasTypeScript(widths, heights, 64, 1);

    expect(wasmPack.packedCount).toBe(10);
    expect(wasmPack.packedCount).toBe(tsPack.packedCount);
    expect(wasmPack.rects).toEqual(tsPack.rects);
    expect(wasmPack.utilization).toBeGreaterThan(0.8);

    const uv = chartRectToUv2(wasmPack.rects[0], 64);
    expect(uv.u0).toBeGreaterThan(0);
    expect(uv.u1).toBeLessThan(1);
    expect(uv.u1).toBeGreaterThan(uv.u0);
  });

  it('R5a: Rust lightmap baker matches TypeScript texel-for-texel with sun shadows, AO, and gutter dilation', () => {
    const charts: LightmapChart[] = [
      {
        origin: { x: -8, y: 0, z: -8 },
        uAxis: { x: 16, y: 0, z: 0 },
        vAxis: { x: 0, y: 0, z: 16 },
        normal: { x: 0, y: 1, z: 0 },
        width: 24,
        height: 24
      },
      {
        origin: { x: -4, y: 0, z: -4 },
        uAxis: { x: 8, y: 0, z: 0 },
        vAxis: { x: 0, y: 6, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
        width: 12,
        height: 12
      }
    ];
    const occluders = [
      { min: { x: -2, y: 0.5, z: -2 }, max: { x: 2, y: 5, z: 2 } }
    ];
    const lighting: LightmapLightingConfig = {
      sunDirection: { x: 0.4, y: 1.0, z: 0.3 },
      sunColor: [0.75, 0.7, 0.6],
      ambientColor: [0.22, 0.25, 0.32],
      aoSamples: 12,
      aoRadius: 6
    };

    const atlas = bakeLightmapAtlas(charts, occluders, lighting, { atlasSize: 64, padding: 1, useKernel: true });
    const tsBaked = bakeLightmapTypeScript(charts, atlas.rects, occluders, lighting, 64);

    expect(atlas.packedCount).toBe(2);
    expect(atlas.texelsBaked).toBe(24 * 24 + 12 * 12);
    expect(atlas.texelsBaked).toBe(tsBaked.texelsBaked);

    for (let i = 0; i < atlas.rgba.length; i++) {
      expect(Math.abs(atlas.rgba[i] - tsBaked.rgba[i])).toBeLessThanOrEqual(1);
    }

    // Center of floor chart (under the occluder box) must be shadowed compared to corner
    const floorRect = atlas.rects[0];
    const cornerIdx = ((floorRect.v0 + 1) * 64 + (floorRect.u0 + 1)) * 4;
    const centerIdx = ((floorRect.v0 + 12) * 64 + (floorRect.u0 + 12)) * 4;
    expect(atlas.rgba[centerIdx]).toBeLessThan(atlas.rgba[cornerIdx]);

    // 1-texel seam dilation must populate the left gutter texel (u0 - 1, v0)
    const gutterIdx = (floorRect.v0 * 64 + (floorRect.u0 - 1)) * 4;
    expect(atlas.rgba[gutterIdx + 3]).toBe(255);
    expect(atlas.texture.image.width).toBe(64);
  });

  it('R5b: 15-axis SAT OBB-OBB narrowphase in Rust matches TypeScript across 50 random pairs', () => {
    const rand = mulberry32(777);
    let hits = 0;
    for (let i = 0; i < 50; i++) {
      const ca = { x: (rand() - 0.5) * 3, y: (rand() - 0.5) * 3, z: (rand() - 0.5) * 3 };
      const cb = { x: (rand() - 0.5) * 3, y: (rand() - 0.5) * 3, z: (rand() - 0.5) * 3 };
      const ha = { x: 0.6 + rand() * 1.5, y: 0.6 + rand() * 1.5, z: 0.6 + rand() * 1.5 };
      const hb = { x: 0.6 + rand() * 1.5, y: 0.6 + rand() * 1.5, z: 0.6 + rand() * 1.5 };
      const ra = rotationMatrix({ x: rand() * 2, y: rand() * 2, z: rand() * 2 });
      const rb = rotationMatrix({ x: rand() * 2, y: rand() * 2, z: rand() * 2 });

      const wHit = testObbObbWasm(ca, ha, ra, cb, hb, rb);
      const tHit = boxBoxObb(ca, ha, ra, cb, hb, rb);

      expect(Boolean(wHit)).toBe(Boolean(tHit));
      if (wHit && tHit) {
        hits += 1;
        expect(wHit.depth).toBeCloseTo(tHit.depth, 5);
        expect(wHit.normal.x).toBeCloseTo(tHit.normal.x, 5);
        expect(wHit.normal.y).toBeCloseTo(tHit.normal.y, 5);
        expect(wHit.normal.z).toBeCloseTo(tHit.normal.z, 5);
        // Contact plane projection along the separating normal is invariant even on
        // edge-edge axes where dot(normal, edge) === 0 within 1 ULP.
        const wProj = wHit.point.x * wHit.normal.x + wHit.point.y * wHit.normal.y + wHit.point.z * wHit.normal.z;
        const tProj = tHit.point.x * tHit.normal.x + tHit.point.y * tHit.normal.y + tHit.point.z * tHit.normal.z;
        expect(wProj).toBeCloseTo(tProj, 5);
      }
    }
    expect(hits).toBeGreaterThan(10);
  });

  it('R5b: batched contact velocity solver matches TypeScript on a 12-body colliding pile', () => {
    const buildPile = (useWasm: boolean) => {
      const w = new PhysicsWorld();
      w.useWasmBroadphase = useWasm;
      w.addBody(new RigidBody({
        id: 'floor', type: 'static', position: { x: 0, y: -0.5, z: 0 },
        shape: { type: 'box', halfExtents: { x: 10, y: 0.5, z: 10 } }
      }));
      for (let i = 0; i < 12; i++) {
        w.addBody(new RigidBody({
          id: `ball_${i}`,
          type: 'dynamic',
          position: { x: (i % 3) * 0.7 - 0.7, y: 0.6 + Math.floor(i / 3) * 0.75, z: ((i * 7) % 3) * 0.6 - 0.6 },
          velocity: { x: (i % 2 === 0 ? 1 : -1) * 1.5, y: -2, z: 0.5 },
          shape: { type: 'sphere', radius: 0.5 },
          material: { restitution: 0.35, friction: 0.5 }
        }));
      }
      return w;
    };

    const wWasm = buildPile(true);
    const wTs = buildPile(false);

    // Single step: f32 WASM solver matches f64 TS solver to within 1e-3
    wWasm.step(1 / 60);
    wTs.step(1 / 60);
    for (let i = 0; i < 12; i++) {
      const bw = wWasm.getBody(`ball_${i}`)!;
      const bt = wTs.getBody(`ball_${i}`)!;
      expect(bw.position.x).toBeCloseTo(bt.position.x, 3);
      expect(bw.position.y).toBeCloseTo(bt.position.y, 3);
      expect(bw.position.z).toBeCloseTo(bt.position.z, 3);
      expect(bw.velocity.x).toBeCloseTo(bt.velocity.x, 2);
      expect(bw.velocity.y).toBeCloseTo(bt.velocity.y, 2);
      expect(bw.velocity.z).toBeCloseTo(bt.velocity.z, 2);
    }

    // Multi-frame pile settling: remains tightly aligned within f32 vs f64 accumulation tolerance
    for (let step = 0; step < 7; step++) {
      wWasm.step(1 / 60);
      wTs.step(1 / 60);
    }
    for (let i = 0; i < 12; i++) {
      const bw = wWasm.getBody(`ball_${i}`)!;
      const bt = wTs.getBody(`ball_${i}`)!;
      expect(bw.position.x).toBeCloseTo(bt.position.x, 1);
      expect(bw.position.y).toBeCloseTo(bt.position.y, 1);
      expect(bw.position.z).toBeCloseTo(bt.position.z, 1);
    }
    wWasm.clear();
    wTs.clear();
  });

  it('Studio IntelliSense & Snippets cover M21-M26 services, properties, hooks, and Luau syntax', async () => {
    const complete = (code: string) => {
      const state = EditorState.create({ doc: code });
      return mochiLuaCompletionSource(new CompletionContext(state, code.length, false))
        ?.options.map((o) => o.label) ?? [];
    };

    expect(complete('game:')).toContain('GetService');
    expect(complete('Lighting.')).toEqual(expect.arrayContaining(['BloomIntensity', 'Brightness', 'Ambient', 'Saturation']));
    expect(complete('CollectionService:')).toEqual(expect.arrayContaining(['AddTag', 'GetTagged', 'HasTag']));
    expect(complete('UserInputService.')).toEqual(expect.arrayContaining(['InputBegan', 'InputEnded', 'IsKeyDown']));
    expect(complete('React.')).toEqual(expect.arrayContaining(['createElement', 'useState', 'useEffect', 'useRef', 'Fragment']));
    expect(complete('script.Parent.')).toEqual(expect.arrayContaining(['Transparency', 'CanQuery', 'CastShadow', 'GetAttribute', 'SetAttribute', 'Triggered']));

    expect(getExtendedSnippetCompletions().length).toBe(6);
    for (const snip of EXTENDED_SNIPPETS) {
      expect(await checkLuaSyntax(snip.rawCode)).toBeNull();
    }
  });
});
