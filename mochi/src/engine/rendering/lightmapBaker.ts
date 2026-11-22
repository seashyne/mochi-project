// Rust WASM bridge and Three.js UV2 lightmap baker for static scene geometry.
// Implements Item 4 of docs/PLAYCANVAS_ADOPTION.md without PlayCanvas renderer coupling.

import * as THREE from 'three';
import type { AABB } from '../physics/types';
import { getWasmKernel } from '../physics/wasmPhysics';
import { bakeLightmapNative, isTauri, packLightmapAtlasNative } from '../../native/tauriBridge';
import {
  bakeLightmapTypeScript,
  packLightmapAtlasTypeScript,
  type LightmapChart,
  type LightmapLightingConfig,
  type PackedChartRect
} from './lightmapBakerTs';

export type { LightmapChart, LightmapLightingConfig, PackedChartRect };

export interface BakedLightmapAtlas {
  rgba: Uint8Array;
  atlasSize: number;
  rects: PackedChartRect[];
  packedCount: number;
  texelsBaked: number;
  utilization: number;
  texture: THREE.DataTexture;
}

export function packLightmapAtlas(
  widths: ArrayLike<number>,
  heights: ArrayLike<number>,
  atlasSize: number,
  padding = 1,
  useKernel = true
): { rects: PackedChartRect[]; packedCount: number; utilization: number } {
  const count = Math.min(widths.length, heights.length);
  const kernel = useKernel ? getWasmKernel() : null;

  let rects: PackedChartRect[];
  let packedCount: number;

  if (kernel && count > 0 && atlasSize > 0) {
    kernel.scratch_reset();
    const wPtr = kernel.scratch_alloc(count * 4, 4);
    const hPtr = kernel.scratch_alloc(count * 4, 4);
    const outPtr = kernel.scratch_alloc(count * 4 * 4, 4);

    const mem = kernel.memory.buffer;
    const wArr = new Uint32Array(mem, wPtr, count);
    const hArr = new Uint32Array(mem, hPtr, count);
    for (let i = 0; i < count; i++) {
      wArr[i] = Math.max(0, Math.floor(widths[i]));
      hArr[i] = Math.max(0, Math.floor(heights[i]));
    }

    packedCount = kernel.pack_lightmap_atlas(wPtr, hPtr, count, atlasSize, padding, outPtr) >>> 0;
    const raw = new Uint32Array(kernel.memory.buffer, outPtr, count * 4);
    rects = new Array(count);
    for (let i = 0; i < count; i++) {
      const b = i * 4;
      rects[i] = { u0: raw[b], v0: raw[b + 1], width: raw[b + 2], height: raw[b + 3] };
    }
  } else {
    const ts = packLightmapAtlasTypeScript(widths, heights, atlasSize, padding);
    rects = ts.rects;
    packedCount = ts.packedCount;
  }

  let usedArea = 0;
  for (const r of rects) usedArea += r.width * r.height;
  const utilization = atlasSize > 0 ? usedArea / (atlasSize * atlasSize) : 0;
  return { rects, packedCount, utilization };
}

export function bakeLightmap(
  charts: LightmapChart[],
  rects: PackedChartRect[],
  occluders: AABB[],
  lighting: LightmapLightingConfig,
  atlasSize = 128,
  useKernel = true
): { rgba: Uint8Array; texelsBaked: number } {
  const kernel = useKernel ? getWasmKernel() : null;
  if (!kernel || charts.length === 0 || atlasSize <= 0) {
    return bakeLightmapTypeScript(charts, rects, occluders, lighting, atlasSize);
  }

  const cCount = charts.length;
  const oCount = occluders.length;
  const rgbaBytes = atlasSize * atlasSize * 4;

  kernel.scratch_reset();
  const cPtr = kernel.scratch_alloc(cCount * 12 * 4, 4);
  const rPtr = kernel.scratch_alloc(cCount * 4 * 4, 4);
  const oPtr = kernel.scratch_alloc(Math.max(1, oCount * 6) * 4, 4);
  const lPtr = kernel.scratch_alloc(9 * 4, 4);
  const outPtr = kernel.scratch_alloc(rgbaBytes, 4);

  const mem = kernel.memory.buffer;
  const cBuf = new Float32Array(mem, cPtr, cCount * 12);
  const rBuf = new Uint32Array(mem, rPtr, cCount * 4);
  const oBuf = new Float32Array(mem, oPtr, oCount * 6);
  const lBuf = new Float32Array(mem, lPtr, 9);

  for (let i = 0; i < cCount; i++) {
    const ch = charts[i];
    const b = i * 12;
    cBuf[b] = ch.origin.x; cBuf[b + 1] = ch.origin.y; cBuf[b + 2] = ch.origin.z;
    cBuf[b + 3] = ch.uAxis.x; cBuf[b + 4] = ch.uAxis.y; cBuf[b + 5] = ch.uAxis.z;
    cBuf[b + 6] = ch.vAxis.x; cBuf[b + 7] = ch.vAxis.y; cBuf[b + 8] = ch.vAxis.z;
    cBuf[b + 9] = ch.normal.x; cBuf[b + 10] = ch.normal.y; cBuf[b + 11] = ch.normal.z;
    const rc = rects[i] ?? { u0: 0, v0: 0, width: 0, height: 0 };
    const rb = i * 4;
    rBuf[rb] = rc.u0; rBuf[rb + 1] = rc.v0; rBuf[rb + 2] = rc.width; rBuf[rb + 3] = rc.height;
  }

  for (let i = 0; i < oCount; i++) {
    const box = occluders[i];
    const b = i * 6;
    oBuf[b] = box.min.x; oBuf[b + 1] = box.min.y; oBuf[b + 2] = box.min.z;
    oBuf[b + 3] = box.max.x; oBuf[b + 4] = box.max.y; oBuf[b + 5] = box.max.z;
  }

  lBuf[0] = lighting.sunDirection.x;
  lBuf[1] = lighting.sunDirection.y;
  lBuf[2] = lighting.sunDirection.z;
  lBuf[3] = lighting.sunColor[0];
  lBuf[4] = lighting.sunColor[1];
  lBuf[5] = lighting.sunColor[2];
  lBuf[6] = lighting.ambientColor[0];
  lBuf[7] = lighting.ambientColor[1];
  lBuf[8] = lighting.ambientColor[2];

  const texelsBaked = kernel.bake_lightmap(
    cPtr, rPtr, cCount,
    oPtr, oCount,
    lPtr,
    Math.min(64, Math.max(0, Math.floor(lighting.aoSamples ?? 8))),
    lighting.aoRadius ?? 6,
    atlasSize,
    outPtr
  ) >>> 0;

  const rgba = new Uint8Array(kernel.memory.buffer, outPtr, rgbaBytes).slice();
  return { rgba, texelsBaked };
}

/** Packs charts, bakes the RGBA8 lightmap, and wraps it in a linear `THREE.DataTexture`. */
export function bakeLightmapAtlas(
  charts: LightmapChart[],
  occluders: AABB[],
  lighting: LightmapLightingConfig,
  options?: { atlasSize?: number; padding?: number; useKernel?: boolean }
): BakedLightmapAtlas {
  const atlasSize = options?.atlasSize ?? 128;
  const padding = options?.padding ?? 1;
  const useKernel = options?.useKernel !== false;

  const widths = charts.map((c) => c.width);
  const heights = charts.map((c) => c.height);
  const { rects, packedCount, utilization } = packLightmapAtlas(widths, heights, atlasSize, padding, useKernel);
  const { rgba, texelsBaked } = bakeLightmap(charts, rects, occluders, lighting, atlasSize, useKernel);

  const texture = new THREE.DataTexture(rgba, atlasSize, atlasSize, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { rgba, atlasSize, rects, packedCount, texelsBaked, utilization, texture };
}

/**
 * Asynchronous lightmap bake that prefers multithreaded native Rust (Rayon via Tauri IPC)
 * when running inside Mochi Studio Desktop, and transparently falls back to WASM/TS on web.
 */
export async function bakeLightmapAtlasAsync(
  charts: LightmapChart[],
  occluders: AABB[],
  lighting: LightmapLightingConfig,
  options?: { atlasSize?: number; padding?: number; useKernel?: boolean }
): Promise<BakedLightmapAtlas> {
  const atlasSize = options?.atlasSize ?? 128;
  const padding = options?.padding ?? 1;
  const useKernel = options?.useKernel !== false;

  if (useKernel && isTauri() && charts.length > 0 && atlasSize > 0) {
    try {
      const packed = await packLightmapAtlasNative({
        widths: charts.map((c) => Math.max(0, Math.floor(c.width))),
        heights: charts.map((c) => Math.max(0, Math.floor(c.height))),
        atlasSize,
        padding
      });
      if (packed) {
        const flatCharts: number[] = [];
        for (const ch of charts) {
          flatCharts.push(
            ch.origin.x, ch.origin.y, ch.origin.z,
            ch.uAxis.x, ch.uAxis.y, ch.uAxis.z,
            ch.vAxis.x, ch.vAxis.y, ch.vAxis.z,
            ch.normal.x, ch.normal.y, ch.normal.z
          );
        }
        const flatOcc: number[] = [];
        for (const box of occluders) {
          flatOcc.push(box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z);
        }
        const baked = await bakeLightmapNative({
          charts: flatCharts,
          chartRects: Array.from(packed.rects),
          occluders: flatOcc,
          lightingParams: [
            lighting.sunDirection.x, lighting.sunDirection.y, lighting.sunDirection.z,
            lighting.sunColor[0], lighting.sunColor[1], lighting.sunColor[2],
            lighting.ambientColor[0], lighting.ambientColor[1], lighting.ambientColor[2]
          ],
          aoSamples: Math.min(64, Math.max(0, Math.floor(lighting.aoSamples ?? 8))),
          aoRadius: lighting.aoRadius ?? 6,
          atlasSize
        });
        if (baked) {
          const rects: PackedChartRect[] = [];
          let usedArea = 0;
          for (let i = 0; i < charts.length; i++) {
            const b = i * 4;
            const r = { u0: packed.rects[b], v0: packed.rects[b + 1], width: packed.rects[b + 2], height: packed.rects[b + 3] };
            rects.push(r);
            usedArea += r.width * r.height;
          }
          const texture = new THREE.DataTexture(baked.rgba, atlasSize, atlasSize, THREE.RGBAFormat);
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.needsUpdate = true;
          return {
            rgba: baked.rgba,
            atlasSize,
            rects,
            packedCount: packed.packedCount,
            texelsBaked: baked.texelsBaked,
            utilization: usedArea / (atlasSize * atlasSize),
            texture
          };
        }
      }
    } catch {
      // Fall through cleanly to in-process WASM/TS baker.
    }
  }

  return bakeLightmapAtlas(charts, occluders, lighting, options);
}

/** Converts a packed texel rectangle into normalized `[u0, v0, u1, v1]` UV2 coordinates. */
export function chartRectToUv2(
  rect: PackedChartRect,
  atlasSize: number
): { u0: number; v0: number; u1: number; v1: number } {
  if (atlasSize <= 0 || rect.width <= 0 || rect.height <= 0) {
    return { u0: 0, v0: 0, u1: 0, v1: 0 };
  }
  return {
    u0: (rect.u0 + 0.5) / atlasSize,
    v0: (rect.v0 + 0.5) / atlasSize,
    u1: (rect.u0 + rect.width - 0.5) / atlasSize,
    v1: (rect.v0 + rect.height - 0.5) / atlasSize
  };
}
