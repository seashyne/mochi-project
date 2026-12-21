// Author small, rigid details in part-local space. Batch each removable piece
// into one vertex-coloured mesh so seams and trim do not cost extra draws.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number, number];

export const EXPLORER_HEAD_SCALE = 1.38;

export class DetailBatch {
  private readonly shapes: THREE.BufferGeometry[] = [];

  private add(geometry: THREE.BufferGeometry, hex: number, at: Point, rotation: Point) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    if (shape !== geometry) geometry.dispose();
    shape.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...at);
    shape.deleteAttribute('uv');
    const tint = new THREE.Color(hex);
    const colors = new Float32Array(shape.getAttribute('position').count * 3);
    for (let n = 0; n < colors.length; n += 3) tint.toArray(colors, n);
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.shapes.push(shape);
  }

  box(color: number, center: Point, size: Point, radius = 0, tilt: Point = [0, 0, 0]) {
    const shape = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size);
    this.add(shape, color, center, tilt);
  }

  oval(color: number, center: Point, radii: Point, tilt: Point = [0, 0, 0]) {
    this.add(new THREE.SphereGeometry(1, 12, 8).scale(...radii), color, center, tilt);
  }

  arc(color: number, start: Point, middle: Point, end: Point, radius: number) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...start), new THREE.Vector3(...middle), new THREE.Vector3(...end)
    );
    this.add(new THREE.TubeGeometry(curve, 10, radius, 6), color, [0, 0, 0], [0, 0, 0]);
  }

  finish() {
    const geometry = mergeGeometries(this.shapes);
    for (const shape of this.shapes) shape.dispose();
    return geometry;
  }
}

// Templates never enter a scene. Disposing one avatar must not invalidate a
// different player's GPU buffers or an already-mounted Studio dummy.
export type DetailRecipe = (batch: DetailBatch) => void;
const templates = new Map<DetailRecipe, THREE.BufferGeometry>();

export function detailGeometry(recipe: DetailRecipe) {
  let geometry = templates.get(recipe);
  if (!geometry) {
    const batch = new DetailBatch();
    recipe(batch);
    geometry = batch.finish();
    templates.set(recipe, geometry);
  }
  return geometry.clone();
}
