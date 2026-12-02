// Hybrid CSG Boolean dispatcher: offloads to pure-Rust `mochi-kernel` via Tauri
// `spawn_blocking` on Desktop, and degrades seamlessly to TypeScript BSP on Web.

import * as THREE from 'three';
import { isTauri } from '@/native/tauriBridge';
import { csgBooleanNative, type CsgMeshNativeInput } from '@/native/tauriComputeBridge';
import {
  buildCornerWedgeGeometry,
  buildCsgBufferGeometry,
  buildWedgeGeometry,
  type CsgSerializedMesh
} from './partGeometries';
import { buildCsgOperationObject } from './csgBoolean';
import type { StudioObject } from './types';

function geometryForCsgSource(obj: StudioObject): THREE.BufferGeometry {
  if (obj.csgMesh && obj.csgMesh.positions.length >= 9) {
    return buildCsgBufferGeometry(obj.csgMesh);
  }
  switch (obj.type) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 16, 12);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
    case 'ramp':
      return buildWedgeGeometry();
    case 'corner_wedge':
      return buildCornerWedgeGeometry();
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function extractWorldTriangleBuffers(obj: StudioObject): CsgMeshNativeInput {
  const raw = geometryForCsgSource(obj);
  const geom = raw.index ? raw.toNonIndexed() : raw;
  if (geom !== raw) raw.dispose();

  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ')
    ),
    new THREE.Vector3(obj.scale.x, obj.scale.y, obj.scale.z)
  );
  const normalMat = new THREE.Matrix3().getNormalMatrix(matrix);
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const positions: number[] = [];
  const normals: number[] = [];
  const tmpP = new THREE.Vector3();
  const tmpN = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    tmpP.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(matrix);
    positions.push(tmpP.x, tmpP.y, tmpP.z);
    if (normAttr) {
      tmpN.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(normalMat).normalize();
      normals.push(tmpN.x, tmpN.y, tmpN.z);
    }
  }
  geom.dispose();
  return { positions, normals };
}

/**
 * Runs CSG Union / Subtract asynchronously: uses native multi-core Rust (`mochi-kernel`)
 * inside Tauri Desktop apps and falls back cleanly to in-browser TypeScript BSP on Web.
 */
export async function buildCsgOperationObjectAsync(
  sources: StudioObject[],
  op: 'union' | 'subtract'
): Promise<{ object: StudioObject; backend: 'rust-native' | 'ts' } | null> {
  if (sources.length < 2) return null;

  if (isTauri()) {
    const buffers = sources.map(extractWorldTriangleBuffers);
    const native = await csgBooleanNative(op, buffers);
    if (native && native.positions.length >= 9) {
      const base = sources[0];
      const csgMesh: CsgSerializedMesh = {
        positions: native.positions,
        normals: native.normals,
        op
      };
      return {
        backend: 'rust-native',
        object: {
          ...base,
          id: `csg_${op}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          name: `${base.name}_${op === 'union' ? 'Union' : 'Cut'}`,
          type: 'block',
          position: {
            x: Number(native.center[0].toFixed(3)),
            y: Number(native.center[1].toFixed(3)),
            z: Number(native.center[2].toFixed(3))
          },
          rotation: { x: 0, y: 0, z: 0 },
          scale: {
            x: Number(native.scale[0].toFixed(3)),
            y: Number(native.scale[1].toFixed(3)),
            z: Number(native.scale[2].toFixed(3))
          },
          csgMesh,
          csgSources: sources.map((s) => JSON.parse(JSON.stringify(s)) as StudioObject)
        }
      };
    }
  }

  const tsObj = buildCsgOperationObject(sources, op);
  return tsObj ? { object: tsObj, backend: 'ts' } : null;
}
