// M31 UGC .glb accessory audit powered by mochi-physics-wasm (`audit_accessory_mesh`)
// with an exact pure-TypeScript reference fallback and GLB header metadata parser.

import { getWasmKernel } from '../physics/wasmPhysics';
import type { AccessoryKind } from '../../api/types';

export const MAX_UGC_TRIANGLES = 2500;

export const SLOT_EXTENT_LIMITS: Record<string, [number, number, number]> = {
  hat: [1.6, 1.6, 1.6],
  hair: [1.6, 1.6, 1.6],
  face: [1.2, 1.0, 1.0],
  shirt: [2.2, 2.2, 1.8],
  back: [2.4, 2.4, 2.2],
  pants: [2.0, 2.2, 1.6]
};

export interface UgcAuditResult {
  valid: boolean;
  code: number; // 0 ok, -1 invalid args, -2 corrupt/nan/oob, -3 >maxTris, -4 >bounds
  triangles: number;
  extents: [number, number, number];
  usedKernel: boolean;
}

export function auditAccessoryMeshReference(
  positions: Float32Array,
  indices: Uint32Array | null,
  maxTriangles: number,
  limit: [number, number, number]
): Omit<UgcAuditResult, 'usedKernel'> {
  const vertexCount = Math.floor(positions.length / 3);
  if (vertexCount === 0 || limit.some((v) => !(v > 0))) {
    return { valid: false, code: -1, triangles: 0, extents: [0, 0, 0] };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertexCount; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      return { valid: false, code: -2, triangles: 0, extents: [0, 0, 0] };
    }
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  let triCount = 0;
  if (indices && indices.length > 0) {
    if (indices.length % 3 !== 0) return { valid: false, code: -2, triangles: 0, extents: [0, 0, 0] };
    for (let i = 0; i < indices.length; i++) {
      if (indices[i] >= vertexCount) return { valid: false, code: -2, triangles: 0, extents: [0, 0, 0] };
    }
    triCount = indices.length / 3;
  } else {
    if (vertexCount % 3 !== 0) return { valid: false, code: -2, triangles: 0, extents: [0, 0, 0] };
    triCount = vertexCount / 3;
  }

  const ex = Math.max(0, maxX - minX);
  const ey = Math.max(0, maxY - minY);
  const ez = Math.max(0, maxZ - minZ);
  const extents: [number, number, number] = [ex, ey, ez];

  if (triCount === 0 || triCount > maxTriangles) return { valid: false, code: -3, triangles: triCount, extents };
  if (ex > limit[0] || ey > limit[1] || ez > limit[2]) return { valid: false, code: -4, triangles: triCount, extents };
  return { valid: true, code: 0, triangles: triCount, extents };
}

export function auditAccessoryMesh(
  positions: Float32Array,
  indices: Uint32Array | null,
  slot: AccessoryKind | string,
  maxTriangles = MAX_UGC_TRIANGLES
): UgcAuditResult {
  const limit = SLOT_EXTENT_LIMITS[slot] ?? SLOT_EXTENT_LIMITS.hat;
  const wasm = getWasmKernel();
  if (wasm) {
    const vertexCount = Math.floor(positions.length / 3);
    const posPtr = wasm.alloc_f32_buffer(Math.max(1, positions.length));
    const outPtr = wasm.alloc_f32_buffer(4);
    const idxLen = indices?.length ?? 0;
    const idxPtr = idxLen > 0 ? wasm.alloc_u8_buffer(idxLen * 4) : 0;
    try {
      new Float32Array(wasm.memory.buffer, posPtr, positions.length).set(positions);
      if (idxLen > 0 && indices) new Uint32Array(wasm.memory.buffer, idxPtr, idxLen).set(indices);
      const code = wasm.audit_accessory_mesh(posPtr, vertexCount, idxPtr, idxLen, maxTriangles, limit[0], limit[1], limit[2], outPtr);
      const metrics = new Float32Array(wasm.memory.buffer, outPtr, 4);
      return {
        valid: code === 0,
        code,
        triangles: Math.trunc(metrics[0] || 0),
        extents: [metrics[1] || 0, metrics[2] || 0, metrics[3] || 0],
        usedKernel: true
      };
    } finally {
      wasm.free_f32_buffer(posPtr, Math.max(1, positions.length));
      wasm.free_f32_buffer(outPtr, 4);
      if (idxLen > 0) wasm.free_u8_buffer(idxPtr, idxLen * 4);
    }
  }
  return { ...auditAccessoryMeshReference(positions, indices, maxTriangles, limit), usedKernel: false };
}

/** Extracts triangle count and AABB bounds directly from a binary .glb JSON chunk. */
export function extractGlbBounds(bytes: Uint8Array): { triangles: number; extents: [number, number, number] } | null {
  if (bytes.byteLength < 20) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) return null; // 'glTF'
  const jsonLen = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLen > bytes.byteLength) return null;
  try {
    const rawJson = new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)).replace(/\0+$/g, '').trim();
    const json = JSON.parse(rawJson) as {
      meshes?: Array<{ primitives?: Array<{ indices?: number; attributes?: { POSITION?: number } }> }>;
      accessors?: Array<{ count?: number; min?: number[]; max?: number[] }>;
    };
    let triangles = 0;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of json.meshes ?? []) {
      for (const prim of mesh.primitives ?? []) {
        const posAcc = prim.attributes?.POSITION !== undefined ? json.accessors?.[prim.attributes.POSITION] : undefined;
        const idxAcc = prim.indices !== undefined ? json.accessors?.[prim.indices] : undefined;
        const count = idxAcc?.count ?? posAcc?.count ?? 0;
        triangles += Math.floor(count / 3);
        if (posAcc?.min && posAcc?.max && posAcc.min.length >= 3 && posAcc.max.length >= 3) {
          for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a], posAcc.min[a]);
            max[a] = Math.max(max[a], posAcc.max[a]);
          }
        }
      }
    }
    const extents: [number, number, number] = [
      Number.isFinite(min[0]) ? Math.max(0.05, max[0] - min[0]) : 0.6,
      Number.isFinite(min[1]) ? Math.max(0.05, max[1] - min[1]) : 0.6,
      Number.isFinite(min[2]) ? Math.max(0.05, max[2] - min[2]) : 0.6
    ];
    return triangles > 0 ? { triangles, extents } : null;
  } catch {
    return null;
  }
}
