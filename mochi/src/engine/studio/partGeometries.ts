// Procedural 3D geometries for Studio Parts: Wedge, CornerWedge, climbable Truss,
// and deserialized CSG Boolean Union / Subtract meshes.

import * as THREE from 'three';

export interface CsgSerializedMesh {
  /** Flat XYZ vertex positions in local normalized space (3 numbers per vertex). */
  positions: number[];
  /** Flat XYZ vertex normals (3 numbers per vertex). */
  normals: number[];
  /** Operation that produced this CSG solid. */
  op: 'union' | 'subtract';
}

export function buildWedgeGeometry(): THREE.BufferGeometry {
  // Right triangle rising toward +X, extruded across Z and centred at origin.
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5);
  shape.lineTo(0.5, -0.5);
  shape.lineTo(0.5, 0.5);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geom.translate(0, 0, -0.5);
  return geom;
}

/**
 * Corner wedge pyramid with flat base on y=-0.5, vertical walls on +X and +Z,
 * and sloped roof faces meeting cleanly at the corner peak (+0.5, +0.5, +0.5).
 */
export function buildCornerWedgeGeometry(): THREE.BufferGeometry {
  const b00 = [-0.5, -0.5, -0.5];
  const b10 = [0.5, -0.5, -0.5];
  const b11 = [0.5, -0.5, 0.5];
  const b01 = [-0.5, -0.5, 0.5];
  const top = [0.5, 0.5, 0.5];

  const verts = [
    // Bottom face (y = -0.5, normal -Y)
    ...b00, ...b10, ...b11,
    ...b00, ...b11, ...b01,
    // Back vertical triangle (+X wall: b10 -> top -> b11)
    ...b10, ...top, ...b11,
    // Right vertical triangle (+Z wall: b11 -> top -> b01)
    ...b11, ...top, ...b01,
    // Sloped face (-Z side: b00 -> top -> b10)
    ...b00, ...top, ...b10,
    // Sloped face (-X side: b01 -> top -> b00)
    ...b01, ...top, ...b00
  ];

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geom.computeVertexNormals();
  return geom;
}

function appendBoxTriangles(
  outPos: number[],
  cx: number, cy: number, cz: number,
  sx: number, sy: number, sz: number
): void {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  box.translate(cx, cy, cz);
  const nonIndexed = box.toNonIndexed();
  const pos = nonIndexed.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    outPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  }
  box.dispose();
  nonIndexed.dispose();
}

/**
 * Climbable lattice Truss part: four corner rails plus cross-rungs inside a unit cube.
 */
export function buildTrussGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const bar = 0.14;
  const edge = 0.5 - bar / 2;

  // 4 vertical corner posts
  for (const sx of [-edge, edge]) {
    for (const sz of [-edge, edge]) {
      appendBoxTriangles(positions, sx, 0, sz, bar, 1, bar);
    }
  }

  // Horizontal ladder rungs at top, middle, and bottom
  for (const y of [-edge, 0, edge]) {
    appendBoxTriangles(positions, 0, y, -edge, 1, bar, bar);
    appendBoxTriangles(positions, 0, y, edge, 1, bar, bar);
    appendBoxTriangles(positions, -edge, y, 0, bar, bar, 1);
    appendBoxTriangles(positions, edge, y, 0, bar, bar, 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Rebuilds a Three.js BufferGeometry from a serialized CSG Union/Subtract mesh. */
export function buildCsgBufferGeometry(csg: CsgSerializedMesh): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(csg.positions, 3));
  if (csg.normals.length === csg.positions.length) {
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(csg.normals, 3));
  } else {
    geom.computeVertexNormals();
  }
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}
