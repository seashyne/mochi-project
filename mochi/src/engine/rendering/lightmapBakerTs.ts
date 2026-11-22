// Pure TypeScript reference implementation of the UV2 lightmap atlas packer and
// hemisphere-AO + directional sun shadow baker (fallback and parity oracle).

import { slabRaycast } from '../physics/raycastAABB';
import type { AABB, PhysicsVec3 } from '../physics/types';

export interface LightmapChart {
  origin: PhysicsVec3;
  uAxis: PhysicsVec3;
  vAxis: PhysicsVec3;
  normal: PhysicsVec3;
  width: number;
  height: number;
}

export interface PackedChartRect {
  u0: number;
  v0: number;
  width: number;
  height: number;
}

export interface LightmapLightingConfig {
  sunDirection: PhysicsVec3;
  sunColor: [number, number, number];
  ambientColor: [number, number, number];
  aoSamples?: number;
  aoRadius?: number;
}

export function packLightmapAtlasTypeScript(
  widths: ArrayLike<number>,
  heights: ArrayLike<number>,
  atlasSize: number,
  padding = 1
): { rects: PackedChartRect[]; packedCount: number } {
  const count = Math.min(widths.length, heights.length);
  const rects: PackedChartRect[] = Array.from({ length: count }, () => ({
    u0: 0, v0: 0, width: 0, height: 0
  }));
  if (count === 0 || atlasSize <= 0) return { rects, packedCount: 0 };

  const order = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => (heights[b] - heights[a]) || (widths[b] - widths[a]) || (a - b)
  );

  let curX = padding;
  let curY = padding;
  let shelfH = 0;
  let packedCount = 0;

  for (const idx of order) {
    const cw = Math.floor(widths[idx]);
    const ch = Math.floor(heights[idx]);
    if (cw <= 0 || ch <= 0) continue;
    const neededW = cw + padding;
    const neededH = ch + padding;
    if (padding + neededW > atlasSize || padding + neededH > atlasSize) continue;

    if (curX + neededW > atlasSize) {
      curX = padding;
      curY += shelfH + padding;
      shelfH = 0;
    }
    if (curY + neededH > atlasSize) continue;

    rects[idx] = { u0: curX, v0: curY, width: cw, height: ch };
    curX += neededW;
    if (ch > shelfH) shelfH = ch;
    packedCount += 1;
  }

  return { rects, packedCount };
}

function occludedByAny(
  origin: PhysicsVec3,
  dir: PhysicsVec3,
  maxDist: number,
  boxes: AABB[]
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    if (slabRaycast(origin, dir, boxes[i], maxDist).hit) return true;
  }
  return false;
}

function buildTangentBasis(n: PhysicsVec3): { t: PhysicsVec3; b: PhysicsVec3 } {
  let tx = 1;
  let ty = 0;
  let tz = 0;
  if (Math.abs(n.y) < 0.99) {
    const len = Math.max(1e-6, Math.hypot(n.x, n.z));
    tx = -n.z / len;
    ty = 0;
    tz = n.x / len;
  }
  return {
    t: { x: tx, y: ty, z: tz },
    b: {
      x: n.y * tz - n.z * ty,
      y: n.z * tx - n.x * tz,
      z: n.x * ty - n.y * tx
    }
  };
}

function clampU8(v: number): number {
  return Math.floor(Math.min(1, Math.max(0, v)) * 255 + 0.5);
}

export function bakeLightmapTypeScript(
  charts: LightmapChart[],
  rects: PackedChartRect[],
  occluders: AABB[],
  lighting: LightmapLightingConfig,
  atlasSize: number
): { rgba: Uint8Array; texelsBaked: number } {
  const rgba = new Uint8Array(atlasSize * atlasSize * 4);
  if (atlasSize <= 0 || charts.length === 0) return { rgba, texelsBaked: 0 };

  const sLen = Math.max(1e-6, Math.hypot(lighting.sunDirection.x, lighting.sunDirection.y, lighting.sunDirection.z));
  const sunDir: PhysicsVec3 = {
    x: lighting.sunDirection.x / sLen,
    y: lighting.sunDirection.y / sLen,
    z: lighting.sunDirection.z / sLen
  };
  const samples = Math.min(64, Math.max(0, Math.floor(lighting.aoSamples ?? 8)));
  const aoRadius = lighting.aoRadius ?? 6;
  const goldenAngle = 2.3999631;
  const localDirs: PhysicsVec3[] = [];
  for (let s = 0; s < samples; s++) {
    const t = (s + 0.5) / samples;
    const r = Math.sqrt(t);
    const phi = s * goldenAngle;
    localDirs.push({
      x: r * Math.cos(phi),
      y: Math.sqrt(Math.max(0.05, 1 - t)),
      z: r * Math.sin(phi)
    });
  }

  let texelsBaked = 0;
  const BIAS = 0.025;
  const SUN_DIST = 500;

  for (let c = 0; c < charts.length; c++) {
    const rect = rects[c];
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    const { u0, v0, width: cw, height: ch } = rect;
    if (u0 + cw > atlasSize || v0 + ch > atlasSize) continue;

    const chDef = charts[c];
    const nLen = Math.max(1e-6, Math.hypot(chDef.normal.x, chDef.normal.y, chDef.normal.z));
    const norm: PhysicsVec3 = {
      x: chDef.normal.x / nLen,
      y: chDef.normal.y / nLen,
      z: chDef.normal.z / nLen
    };
    const { t: tang, b: bitang } = buildTangentBasis(norm);
    const ndotl = Math.max(0, norm.x * sunDir.x + norm.y * sunDir.y + norm.z * sunDir.z);

    for (let ty = 0; ty < ch; ty++) {
      const fv = (ty + 0.5) / ch;
      for (let tx = 0; tx < cw; tx++) {
        const fu = (tx + 0.5) / cw;
        const p: PhysicsVec3 = {
          x: chDef.origin.x + chDef.uAxis.x * fu + chDef.vAxis.x * fv + norm.x * BIAS,
          y: chDef.origin.y + chDef.uAxis.y * fu + chDef.vAxis.y * fv + norm.y * BIAS,
          z: chDef.origin.z + chDef.uAxis.z * fu + chDef.vAxis.z * fv + norm.z * BIAS
        };

        const sunVis = ndotl > 0 && !occludedByAny(p, sunDir, SUN_DIST, occluders) ? 1 : 0;
        let ao = 1;
        if (samples > 0 && aoRadius > 0) {
          let clear = 0;
          for (const ld of localDirs) {
            const dir: PhysicsVec3 = {
              x: tang.x * ld.x + norm.x * ld.y + bitang.x * ld.z,
              y: tang.y * ld.x + norm.y * ld.y + bitang.y * ld.z,
              z: tang.z * ld.x + norm.z * ld.y + bitang.z * ld.z
            };
            if (!occludedByAny(p, dir, aoRadius, occluders)) clear += 1;
          }
          ao = clear / samples;
        }

        const dst = ((v0 + ty) * atlasSize + (u0 + tx)) * 4;
        rgba[dst] = clampU8(lighting.ambientColor[0] * ao + lighting.sunColor[0] * ndotl * sunVis);
        rgba[dst + 1] = clampU8(lighting.ambientColor[1] * ao + lighting.sunColor[1] * ndotl * sunVis);
        rgba[dst + 2] = clampU8(lighting.ambientColor[2] * ao + lighting.sunColor[2] * ndotl * sunVis);
        rgba[dst + 3] = 255;
        texelsBaked += 1;
      }
    }

    // 1-texel seam dilation
    if (u0 > 0) {
      for (let ty = 0; ty < ch; ty++) {
        const s = ((v0 + ty) * atlasSize + u0) * 4;
        const d = ((v0 + ty) * atlasSize + (u0 - 1)) * 4;
        rgba.set(rgba.subarray(s, s + 4), d);
      }
    }
    if (u0 + cw < atlasSize) {
      for (let ty = 0; ty < ch; ty++) {
        const s = ((v0 + ty) * atlasSize + (u0 + cw - 1)) * 4;
        const d = ((v0 + ty) * atlasSize + (u0 + cw)) * 4;
        rgba.set(rgba.subarray(s, s + 4), d);
      }
    }
    if (v0 > 0) {
      const s = (v0 * atlasSize + u0) * 4;
      const d = ((v0 - 1) * atlasSize + u0) * 4;
      rgba.set(rgba.subarray(s, s + cw * 4), d);
    }
    if (v0 + ch < atlasSize) {
      const s = ((v0 + ch - 1) * atlasSize + u0) * 4;
      const d = ((v0 + ch) * atlasSize + u0) * 4;
      rgba.set(rgba.subarray(s, s + cw * 4), d);
    }
  }

  return { rgba, texelsBaked };
}
