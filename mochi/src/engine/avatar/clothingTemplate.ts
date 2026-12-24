// Mochi clothing template: the UV layout that creator-painted shirts and pants
// are mapped onto. The canvas size and the region layout are Mochi's own design:
// a square canvas per garment where every face gets its true aspect ratio, so
// artwork is never stretched. Transparent pixels show the body colour
// underneath, like a real garment.

import * as THREE from 'three';
import type { HumanoidPart } from './avatarBuilder';

export type ClothingSlot = 'shirt' | 'pants';
export type RegionSide = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'inner' | 'outer';

/** Square canvas side, in pixels. */
export const CLOTHING_TEMPLATE_SIZE = 1024;
export const CLOTHING_SLOTS: ClothingSlot[] = ['shirt', 'pants'];
/** Registry style marker for garments painted on this template. */
export const TEXTURE_RENDER_STYLE = 'texture';

export function isClothingSlot(value: unknown): value is ClothingSlot {
  return value === 'shirt' || value === 'pants';
}

/** The full-body skin is a texture slot, but not a garment slot. */
export function isSkinSlot(value: unknown): value is 'skin' {
  return value === 'skin';
}

/** Body parts each garment is painted onto. */
export const CLOTHING_PARTS: Record<ClothingSlot, HumanoidPart[]> = {
  shirt: ['torso', 'leftArm', 'rightArm'],
  pants: ['leftLeg', 'rightLeg']
};

/** Shared dimensions for the rounded body meshes and painted templates. */
export const BODY_PART_SIZES: Record<HumanoidPart, [number, number, number]> = {
  head: [0.55, 0.55, 0.55],
  torso: [0.85, 0.95, 0.5],
  leftArm: [0.35, 0.85, 0.35],
  rightArm: [0.35, 0.85, 0.35],
  leftLeg: [0.38, 0.9, 0.38],
  rightLeg: [0.38, 0.9, 0.38]
};

// three.js BoxGeometry face order.
export const FACE = { RIGHT: 0, LEFT: 1, TOP: 2, BOTTOM: 3, FRONT: 4, BACK: 5 } as const;

export interface ClothingRegion {
  part: HumanoidPart;
  face: number;
  side: RegionSide;
  /** UV rectangle in unit space; v grows upwards, as sampled from an image. */
  rect: { u0: number; v0: number; u1: number; v1: number };
}

// A row is a list of faces separated by gaps; a bare number is a wider spacer.
type CellSpec = [part: HumanoidPart, face: number] | number;
const GAP = 0.06;
const GROUP_GAP = 0.26;

const torso = (face: number): CellSpec => ['torso', face];
const leftArm = (face: number): CellSpec => ['leftArm', face];
const rightArm = (face: number): CellSpec => ['rightArm', face];
const leftLeg = (face: number): CellSpec => ['leftLeg', face];
const rightLeg = (face: number): CellSpec => ['rightLeg', face];

// Each limb reads outer | front | inner | back, so the outside of an arm or leg
// is one continuous strip. The torso reads side | front | side | back.
const ROWS: Record<ClothingSlot, CellSpec[][]> = {
  shirt: [
    [torso(0), GAP, torso(4), GAP, torso(1), GAP, torso(5)],
    [leftArm(1), GAP, leftArm(4), GAP, leftArm(0), GAP, leftArm(5), GROUP_GAP,
      rightArm(0), GAP, rightArm(4), GAP, rightArm(1), GAP, rightArm(5)],
    [leftArm(2), GAP, leftArm(3), GAP, rightArm(2), GAP, rightArm(3), GROUP_GAP,
      torso(2), GAP, torso(3)]
  ],
  pants: [
    [leftLeg(1), GAP, leftLeg(4), GAP, leftLeg(0), GAP, leftLeg(5), GROUP_GAP,
      rightLeg(0), GAP, rightLeg(4), GAP, rightLeg(1), GAP, rightLeg(5)],
    [leftLeg(2), GAP, leftLeg(3), GAP, rightLeg(2), GAP, rightLeg(3)]
  ]
};

export function faceSize(part: HumanoidPart, face: number, sizes: Record<HumanoidPart, [number, number, number]>): [number, number] {
  const [w, h, d] = sizes[part];
  if (face === 0 || face === 1) return [d, h];
  if (face === 2 || face === 3) return [w, d];
  return [w, h];
}

export function sideOf(part: HumanoidPart, face: number): RegionSide {
  if (face === 2) return 'top';
  if (face === 3) return 'bottom';
  if (face === 4) return 'front';
  if (face === 5) return 'back';
  const plusX = face === 0;
  if (part === 'torso') return plusX ? 'right' : 'left';
  if (part === 'leftArm' || part === 'leftLeg') return plusX ? 'inner' : 'outer';
  return plusX ? 'outer' : 'inner';
}

const layoutCache = new Map<string, ClothingRegion[]>();

/**
 * Lays the faces of one garment out on the unit square. Every face keeps its
 * real aspect ratio and the whole drawing is scaled uniformly and centred, so
 * the unused rest of the canvas is a safe margin against filter bleed.
 */
export function buildClothingLayout(
  slot: ClothingSlot,
  sizes: Record<HumanoidPart, [number, number, number]> = BODY_PART_SIZES
): ClothingRegion[] {
  const cacheKey = `${slot}:${JSON.stringify(sizes)}`;
  const cached = layoutCache.get(cacheKey);
  if (cached) return cached;

  const rows = ROWS[slot];
  const width = (spec: CellSpec) => (typeof spec === 'number' ? spec : faceSize(spec[0], spec[1], sizes)[0]);
  const height = (spec: CellSpec) => (typeof spec === 'number' ? 0 : faceSize(spec[0], spec[1], sizes)[1]);
  const rowWidths = rows.map((row) => row.reduce<number>((sum, spec) => sum + width(spec), 0));
  const rowHeights = rows.map((row) => Math.max(...row.map(height)));
  const totalWidth = Math.max(...rowWidths);
  const totalHeight = rowHeights.reduce((sum, h) => sum + h, 0) + GAP * (rows.length - 1);
  const scale = Math.min(1 / totalWidth, 1 / totalHeight);
  const originX = (1 - totalWidth * scale) / 2;
  const originY = (1 - totalHeight * scale) / 2;

  const regions: ClothingRegion[] = [];
  let y = originY;
  rows.forEach((row, index) => {
    let x = originX + ((totalWidth - rowWidths[index]) * scale) / 2;
    for (const spec of row) {
      if (typeof spec === 'number') {
        x += spec * scale;
        continue;
      }
      const [w, h] = faceSize(spec[0], spec[1], sizes);
      const u1 = x + w * scale;
      const v1 = 1 - y;
      regions.push({
        part: spec[0],
        face: spec[1],
        side: sideOf(spec[0], spec[1]),
        rect: { u0: x, v0: v1 - h * scale, u1, v1 }
      });
      x = u1;
    }
    y += (rowHeights[index] + GAP) * scale;
  });
  layoutCache.set(cacheKey, regions);
  return regions;
}

/**
 * Both the original box and the rounded body have six consecutive sets of
 * face-local UVs. Rounded edges add vertices that must stay in the same island.
 */
export function applyPartUv<T extends THREE.BufferGeometry>(
  geometry: T, part: HumanoidPart, layout: readonly ClothingRegion[]
): T {
  const uv = geometry.getAttribute('uv');
  if (!uv || uv.itemSize !== 2 || uv.count < 24 || uv.count % 6) return geometry;
  const perFace = uv.count / 6;
  for (const region of layout) {
    if (region.part !== part) continue;
    const { u0, v0, u1, v1 } = region.rect;
    const start = region.face * perFace;
    for (let i = start; i < start + perFace; i++) {
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

export function applyClothingUv<T extends THREE.BufferGeometry>(
  geometry: T,
  slot: ClothingSlot,
  part: HumanoidPart
): T {
  return applyPartUv(geometry, part, buildClothingLayout(slot));
}

/** A slightly inflated copy of a body box that carries the garment texture. */
export function createClothingShellGeometry(
  base: THREE.BufferGeometry,
  slot: ClothingSlot,
  part: HumanoidPart,
  inflate = 0.06
): THREE.BufferGeometry {
  const geometry = base.clone();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, position.getX(i) * (1 + inflate), position.getY(i) * (1 + inflate), position.getZ(i) * (1 + inflate));
  }
  position.needsUpdate = true;
  return applyClothingUv(geometry, slot, part);
}
