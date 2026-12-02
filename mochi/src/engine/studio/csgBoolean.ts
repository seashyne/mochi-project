// Pure Three.js BSP-tree CSG Boolean engine for Studio Parts: Union, Subtract (Carve),
// and non-destructive Separate. Results are re-centered into unit local space so 6-face
// resize handles, gizmos, materials, and serialization work seamlessly.

import * as THREE from 'three';
import {
  buildCornerWedgeGeometry,
  buildCsgBufferGeometry,
  buildWedgeGeometry,
  type CsgSerializedMesh
} from './partGeometries';
import type { StudioObject } from './types';

const EPS = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

class CsgVertex {
  constructor(public pos: THREE.Vector3, public normal: THREE.Vector3) {}
  clone(): CsgVertex { return new CsgVertex(this.pos.clone(), this.normal.clone()); }
  flip(): void { this.normal.negate(); }
  interpolate(other: CsgVertex, t: number): CsgVertex {
    return new CsgVertex(
      this.pos.clone().lerp(other.pos, t),
      this.normal.clone().lerp(other.normal, t).normalize()
    );
  }
}

class CsgPlane {
  constructor(public normal: THREE.Vector3, public w: number) {}
  static fromPoints(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): CsgPlane | null {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-10) return null;
    n.normalize();
    return new CsgPlane(n, n.dot(a));
  }
  clone(): CsgPlane { return new CsgPlane(this.normal.clone(), this.w); }
  flip(): void { this.normal.negate(); this.w = -this.w; }

  splitPolygon(
    poly: CsgPolygon,
    coplanarFront: CsgPolygon[],
    coplanarBack: CsgPolygon[],
    front: CsgPolygon[],
    back: CsgPolygon[]
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (const v of poly.vertices) {
      const t = this.normal.dot(v.pos) - this.w;
      const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }
    if (polygonType === COPLANAR) {
      (this.normal.dot(poly.plane.normal) > 0 ? coplanarFront : coplanarBack).push(poly);
    } else if (polygonType === FRONT) {
      front.push(poly);
    } else if (polygonType === BACK) {
      back.push(poly);
    } else {
      const f: CsgVertex[] = [];
      const b: CsgVertex[] = [];
      const len = poly.vertices.length;
      for (let i = 0; i < len; i++) {
        const j = (i + 1) % len;
        const ti = types[i];
        const tj = types[j];
        const vi = poly.vertices[i];
        const vj = poly.vertices[j];
        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
        if ((ti | tj) === SPANNING) {
          const denom = this.normal.dot(new THREE.Vector3().subVectors(vj.pos, vi.pos));
          const t = Math.abs(denom) > 1e-10 ? (this.w - this.normal.dot(vi.pos)) / denom : 0.5;
          const v = vi.interpolate(vj, Math.max(0, Math.min(1, t)));
          f.push(v);
          b.push(v.clone());
        }
      }
      if (f.length >= 3) front.push(new CsgPolygon(f, poly.plane.clone()));
      if (b.length >= 3) back.push(new CsgPolygon(b, poly.plane.clone()));
    }
  }
}

class CsgPolygon {
  constructor(public vertices: CsgVertex[], public plane: CsgPlane) {}
  clone(): CsgPolygon { return new CsgPolygon(this.vertices.map((v) => v.clone()), this.plane.clone()); }
  flip(): void {
    this.vertices.reverse().forEach((v) => v.flip());
    this.plane.flip();
  }
}

class BspNode {
  plane: CsgPlane | null = null;
  front: BspNode | null = null;
  back: BspNode | null = null;
  polygons: CsgPolygon[] = [];

  constructor(polygons?: CsgPolygon[]) {
    if (polygons && polygons.length > 0) this.build(polygons);
  }

  invert(): void {
    for (const p of this.polygons) p.flip();
    this.plane?.flip();
    this.front?.invert();
    this.back?.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons: CsgPolygon[]): CsgPolygon[] {
    if (!this.plane) return polygons.slice();
    let front: CsgPolygon[] = [];
    let back: CsgPolygon[] = [];
    for (const p of polygons) this.plane.splitPolygon(p, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(bsp: BspNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    this.front?.clipTo(bsp);
    this.back?.clipTo(bsp);
  }

  allPolygons(): CsgPolygon[] {
    let out = this.polygons.slice();
    if (this.front) out = out.concat(this.front.allPolygons());
    if (this.back) out = out.concat(this.back.allPolygons());
    return out;
  }

  build(polygons: CsgPolygon[]): void {
    if (polygons.length === 0) return;
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front: CsgPolygon[] = [];
    const back: CsgPolygon[] = [];
    for (const p of polygons) this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    if (front.length > 0) {
      if (!this.front) this.front = new BspNode();
      this.front.build(front);
    }
    if (back.length > 0) {
      if (!this.back) this.back = new BspNode();
      this.back.build(back);
    }
  }
}

function geometryForObject(obj: StudioObject): THREE.BufferGeometry {
  if (obj.csgMesh && obj.csgMesh.positions.length >= 9) return buildCsgBufferGeometry(obj.csgMesh);
  switch (obj.type) {
    case 'sphere': return new THREE.SphereGeometry(0.5, 12, 8);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
    case 'ramp': return buildWedgeGeometry();
    case 'corner_wedge': return buildCornerWedgeGeometry();
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

function objectToPolygons(obj: StudioObject): CsgPolygon[] {
  const rawGeom = geometryForObject(obj);
  const geom = rawGeom.index ? rawGeom.toNonIndexed() : rawGeom;
  if (geom !== rawGeom) rawGeom.dispose();

  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ')),
    new THREE.Vector3(obj.scale.x, obj.scale.y, obj.scale.z)
  );
  const normalMat = new THREE.Matrix3().getNormalMatrix(matrix);
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const polygons: CsgPolygon[] = [];

  for (let i = 0; i + 2 < posAttr.count; i += 3) {
    const p0 = new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(matrix);
    const p1 = new THREE.Vector3(posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1)).applyMatrix4(matrix);
    const p2 = new THREE.Vector3(posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2)).applyMatrix4(matrix);
    const plane = CsgPlane.fromPoints(p0, p1, p2);
    if (!plane) continue;

    const readNorm = (idx: number) =>
      normAttr
        ? new THREE.Vector3(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx)).applyMatrix3(normalMat).normalize()
        : plane.normal.clone();

    polygons.push(
      new CsgPolygon(
        [new CsgVertex(p0, readNorm(i)), new CsgVertex(p1, readNorm(i + 1)), new CsgVertex(p2, readNorm(i + 2))],
        plane
      )
    );
  }
  geom.dispose();
  return polygons;
}

function bspUnion(aPolys: CsgPolygon[], bPolys: CsgPolygon[]): CsgPolygon[] {
  const a = new BspNode(aPolys.map((p) => p.clone()));
  const b = new BspNode(bPolys.map((p) => p.clone()));
  a.clipTo(b);
  b.clipTo(a);
  b.invert();
  b.clipTo(a);
  b.invert();
  a.build(b.allPolygons());
  return a.allPolygons();
}

function bspSubtract(aPolys: CsgPolygon[], bPolys: CsgPolygon[]): CsgPolygon[] {
  const a = new BspNode(aPolys.map((p) => p.clone()));
  const b = new BspNode(bPolys.map((p) => p.clone()));
  a.invert();
  a.clipTo(b);
  b.clipTo(a);
  b.invert();
  b.clipTo(a);
  b.invert();
  a.build(b.allPolygons());
  a.invert();
  return a.allPolygons();
}

/**
 * Combines 2+ StudioObjects via CSG Boolean Union or Subtract (first part minus remaining parts).
 * Returns a new StudioObject containing the normalized mesh and `csgSources` for Separate.
 */
export function buildCsgOperationObject(
  sources: StudioObject[],
  op: 'union' | 'subtract'
): StudioObject | null {
  if (sources.length < 2) return null;
  let resultPolys = objectToPolygons(sources[0]);
  for (let i = 1; i < sources.length; i++) {
    const nextPolys = objectToPolygons(sources[i]);
    resultPolys = op === 'union' ? bspUnion(resultPolys, nextPolys) : bspSubtract(resultPolys, nextPolys);
    if (resultPolys.length === 0) return null;
  }

  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const poly of resultPolys) {
    for (const v of poly.vertices) {
      min.min(v.pos);
      max.max(v.pos);
    }
  }
  const center = new THREE.Vector3().addVectors(min, max).multiplyScalar(0.5);
  const size = new THREE.Vector3().subVectors(max, min);
  const sx = Math.max(0.05, size.x);
  const sy = Math.max(0.05, size.y);
  const sz = Math.max(0.05, size.z);

  const positions: number[] = [];
  const normals: number[] = [];
  for (const poly of resultPolys) {
    const v0 = poly.vertices[0];
    for (let i = 2; i < poly.vertices.length; i++) {
      const tri = [v0, poly.vertices[i - 1], poly.vertices[i]];
      for (const v of tri) {
        positions.push(
          Number(((v.pos.x - center.x) / sx).toFixed(5)),
          Number(((v.pos.y - center.y) / sy).toFixed(5)),
          Number(((v.pos.z - center.z) / sz).toFixed(5))
        );
        normals.push(
          Number(v.normal.x.toFixed(4)),
          Number(v.normal.y.toFixed(4)),
          Number(v.normal.z.toFixed(4))
        );
      }
    }
  }
  if (positions.length < 9) return null;

  const base = sources[0];
  const csgMesh: CsgSerializedMesh = { positions, normals, op };
  return {
    ...base,
    id: `csg_${op}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    name: `${base.name}_${op === 'union' ? 'Union' : 'Cut'}`,
    type: 'block',
    position: { x: Number(center.x.toFixed(3)), y: Number(center.y.toFixed(3)), z: Number(center.z.toFixed(3)) },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: Number(sx.toFixed(3)), y: Number(sy.toFixed(3)), z: Number(sz.toFixed(3)) },
    csgMesh,
    csgSources: sources.map((s) => JSON.parse(JSON.stringify(s)) as StudioObject)
  };
}
