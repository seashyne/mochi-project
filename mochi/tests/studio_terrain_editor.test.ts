import { beforeAll, describe, expect, it } from 'vitest';
import { initWasmPhysics } from '../src/engine/physics/wasmPhysics';
import { DEFAULT_TERRAIN_BRUSH as base, TERRAIN_TOOLS } from '../src/engine/terrain/types';
import { generateTerrainBiome } from '../src/engine/terrain/generation/biomes';
import { decodeTerrainGrid, encodeTerrainGrid } from '../src/engine/terrain/data/codec';
import { applyTerrainBrush, applyTerrainBrushTypeScript } from '../src/engine/terrain/brushes/sculpt';
import { modifiedBrush } from '../src/engine/terrain/brushes/options';
import { mixBiomesReference, mixBiomesWasm, blendTerrain } from '../src/engine/terrain/generation/blend';
import { dragTerrainRect } from '../src/engine/studio/terrain/pointer';
import { copyRegion, drainLayer, editRegion, replaceRegion } from '../src/engine/terrain/regions/operations';
import { clampRect } from '../src/engine/terrain/regions/bounds';
import { rasterizeReference, rasterizeWasm, terrainFromPixels } from '../src/engine/terrain/generation/heightmap';
import { applyTerrainBrushWasm } from '../src/engine/terrain/compute/brushAndNoise';
import { sampleTerrainWorld } from '../src/engine/terrain/collision/sample';

beforeAll(async () => { expect(await initWasmPhysics()).toBe(true); });

describe('Terrain Editor', () => {
  const flat = generateTerrainBiome('flat', 8, 8);
  const rect = { x: 2, z: 1, width: 2, depth: 3 };

  it('matches every brush footprint, direction and modifier on a non-square cave layer', () => {
    const layer = { ...generateTerrainBiome('cavern', 23, 32), waterWaveSpeed: 1.9 };
    for (const tool of TERRAIN_TOOLS) {
      for (const shape of ['sphere','box','cylinder'] as const) {
        for (const direction of ['up','down','both'] as const) {
          const brush = { ...base, tool, shape, direction, opacity: 0.7, radius: 12, strength: 3,
            flattenHeight: 5, tint: true, draw: tool === 'raise', material: 'snow' as const, source: 'rock' as const };
          const actual = applyTerrainBrush(layer, 7, 14, brush);
          expect(actual).toEqual(applyTerrainBrushTypeScript(layer, 7, 14, brush));
          expect(actual.waterWaveSpeed).toBe(1.9);
        }
      }
    }
    expect(modifiedBrush(base, { ctrlKey: true, metaKey: false, shiftKey: false }).tool).toBe('lower');
    expect(modifiedBrush(base, { ctrlKey: true, metaKey: false, shiftKey: true }).tool).toBe('smooth');
    expect(base.tool).toBe('raise');
  });

  it('does not flood on a replace miss and can draw into erased cells', () => {
    const none = applyTerrainBrush(flat,2,2,{ ...base, tool: 'paint', source: 'rock', material: 'water' });
    expect(none.waterLevel).toBeUndefined();
    const hole = editRegion(flat,rect,{ kind: 'delete' });
    const drawn = applyTerrainBrush(hole,2,1,{ ...base, draw: true, material: 'dirt', tint: true, radius: 1, shape: 'box' });
    expect(decodeTerrainGrid(drawn)?.heights[19]).toBe(1);
    expect(decodeTerrainGrid(drawn)?.materials[19]).toBe(7);
    expect(decodeTerrainGrid(flat)?.heights[19]).toBe(2);
  });

  it('supports constrained fill, overlapping moves, clockwise rotation, merge and undo by snapshot', () => {
    const grid = decodeTerrainGrid(flat)!;
    grid.heights.set([1,2],10);
    grid.heights.set([3,4],18);
    grid.heights.set([5,0],26);
    const data = encodeTerrainGrid(grid);
    const dest = { ...rect, x: 3, width: 3, depth: 2 };
    const clip = copyRegion(data,rect)!;
    const moved = editRegion(data, dest, { kind: 'paste', clip, turns: 1, clear: rect, merge: false });
    expect([...copyRegion(moved, dest)!.heights]).toEqual([5,3,1,0,4,2]);
    expect([...copyRegion(data, rect)!.heights]).toEqual([1,2,3,4,5,0]);
    const merged = editRegion(flat, dest, { kind: 'paste', clip, turns: 1, merge: true });
    expect([...copyRegion(merged,dest)!.heights]).toEqual([5,3,1,2,4,2]);
    expect(clampRect(data, { ...rect, x: 7, z: 8 })).toEqual({ x: 7, z: 7, width: 1, depth: 1 });
    const rock = editRegion(data, rect, { kind: 'fill', source: 'grass', material: 'rock', height: 4 });
    expect([...copyRegion(rock, rect)!.materials]).toEqual([1,1,1,1,1,1]);
    expect(editRegion(rock, rect, { kind: 'fill', source: 'grass', material: 'mud' })).toEqual(rock);
  });

  it('keeps cave voids across clipboard operations and gives identical seeds identical terrain', () => {
    const tunnel = generateTerrainBiome('cavern', 16, 16, 2, 2, 34);
    expect(tunnel).toEqual(generateTerrainBiome('cavern', 16, 16, 2, 2, 34));
    expect(tunnel.heights).not.toBe(generateTerrainBiome('cavern',16,16).heights);
    const clip = copyRegion(tunnel,clampRect(tunnel))!;
    const pasted = editRegion(flat,clampRect(flat),{ kind: 'paste', clip, turns: 0, merge: true });
    expect(decodeTerrainGrid(pasted)?.caveCeilings?.some(n => n > 0)).toBe(true);
  });

  it('converts transparency and palette colors to editable, serializable terrain', async () => {
    const pixels = new Uint8ClampedArray([255,255,255,255, 0,0,0,255, 255,255,255,0, 128,128,128,255]);
    const colors = new Uint8ClampedArray([47,127,193,255, 0,0,0,0, 0,0,0,0, 79,154,74,255]);
    const map = await terrainFromPixels(2,2,2,12,'rock',pixels,colors);
    const grid = decodeTerrainGrid(JSON.parse(JSON.stringify(map)))!;
    expect([...grid.heights]).toEqual([12,0,0,6]);
    expect([...grid.materials]).toEqual([6,1,1,0]);
    expect(sampleTerrainWorld({ id: 't', name: 'T', type: 'terrain', position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }, rotation: { x: 0, y: 0, z: 0 }, color: '#ffffff', terrain: map }, 1,1).groundY).toBe(12);
    await expect(terrainFromPixels(65,2,2,12,'rock',pixels)).rejects.toThrow();
  });

  it('limits generation to the requested region, keeps layer water stable and clears painted water', async () => {
    const generated = await blendTerrain(generateTerrainBiome('cavern',13,11),generateTerrainBiome('island',13,11),4,59);
    const result = replaceRegion(flat,rect,generated);
    expect(result.waterLevel).toBe(flat.waterLevel);
    const grid = decodeTerrainGrid(result)!;
    for (let i = 0; i < 64; i++) {
      if (i % 8 >= 2 && i % 8 < 4 && (i >> 3) >= 1 && (i >> 3) < 4) continue;
      expect([grid.heights[i], grid.materials[i]]).toEqual([2,0]);
    }
    const drained = drainLayer(generateTerrainBiome('island',32,32));
    expect(drained.waterLevel).toBe(0);
    expect(decodeTerrainGrid(drained)?.materials.includes(6)).toBe(false);
    expect(dragTerrainRect(rect,{cellX:3,cellZ:2},{cellX:7,cellZ:7},8,8)).toEqual({ ...rect, x:6, z:5 });
    const lifted = editRegion(flat, rect, { kind: 'paste', clip: copyRegion(flat,rect)!, turns: 0, merge: true, offset: 5 });
    expect([...copyRegion(lifted,rect)!.heights]).toEqual([7,7,7,7,7,7]);
  });

  it('matches mixed biomes across non-square, edge and maximum dimensions', () => {
    for (const [width, depth] of [[4,4],[7,32],[31,15],[64,64]]) {
      const a = Uint8Array.from({ length: 4 * width * depth }, (_, i) => i % 30);
      const b = a.slice().reverse();
      for (const seed of [0,12,45,9876]) {
        expect(mixBiomesWasm(a,b,width,7,seed)).toEqual(mixBiomesReference(a,b,width,7,seed));
      }
    }
  });

  it('measures maximum 64 × 64 edits and compares the accelerated raster with its reference', () => {
    const pixels = Uint8ClampedArray.from({ length: 16384 }, (_, i) => (i * 11 + 3) % 256);
    const colors = pixels.slice().reverse();
    const wasm = () => rasterizeWasm(pixels, colors, 32, 2);
    const ts = () => rasterizeReference(pixels, colors, 32, 2);
    expect(wasm()).toEqual(ts());
    expect(rasterizeWasm(pixels, undefined, 16, 2)).toEqual(rasterizeReference(pixels, undefined, 16, 2));
    const map = generateTerrainBiome('flat',64,64);
    const brush = { ...base, tool: 'smooth' as const, shape: 'box' as const, radius: 32, opacity: 0.8 };
    const grid = decodeTerrainGrid(map)!;
    const clip = copyRegion(map, clampRect(map))!;
    const bench = (fn: () => unknown) => {
      for (let i = 0; i < 15; i++) fn();
      const start = performance.now();
      for (let i = 0; i < 100; i++) fn();
      return ((performance.now() - start) / 100).toFixed(3);
    };
    const a = new Uint8Array(pixels), b = new Uint8Array(colors);
    console.log('Blend WASM / TS ms', bench(() => mixBiomesWasm(a,b,64,8,88)), bench(() => mixBiomesReference(a,b,64,8,88)));
    console.log('Raster WASM / TS, brush WASM raw / RLE WASM / RLE TS, rotate RLE ms',
      bench(wasm), bench(ts), bench(() => applyTerrainBrushWasm(grid,32,32,brush)),
      bench(() => applyTerrainBrush(map,32,32,brush)), bench(() => applyTerrainBrushTypeScript(map,32,32,brush)),
      bench(() => editRegion(map, clampRect(map), { kind: 'paste', clip, turns: 1, merge: true })));
  });
});
