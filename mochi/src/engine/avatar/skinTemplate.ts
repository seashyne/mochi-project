// Full-body skin template: one square canvas carries all six R6 parts, under
// the part colours and beneath the shirt/pants garment layers. Every face keeps
// its true aspect ratio and transparent areas reveal the body colour.

import * as THREE from 'three';
import type { HumanoidPart } from './avatarBuilder';
import { BODY_PART_SIZES, faceSize, sideOf, type RegionSide } from './clothingTemplate';

export const SKIN_TEMPLATE_SIZE = 1024;
export const SKIN_PARTS: readonly HumanoidPart[] = [
  'head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'
];

export interface SkinRegion {
  part: HumanoidPart;
  face: number;
  side: RegionSide;
  rect: { u0: number; v0: number; u1: number; v1: number };
}

type Cell = [part: HumanoidPart, face: number] | number;
const GAP = 0.035;
const GROUP_GAP = 0.2;

// Six rows carry every face of all six parts exactly once. Numbers are spacers.
const ROWS: Cell[][] = [
  [['head', 1], GAP, ['head', 4], GAP, ['head', 0], GAP, ['head', 5], GAP, ['head', 2], GAP, ['head', 3]],
  [['torso', 0], GAP, ['torso', 4], GAP, ['torso', 1], GAP, ['torso', 5], GAP, ['torso', 2], GAP, ['torso', 3]],
  [['leftArm', 1], GAP, ['leftArm', 4], GAP, ['leftArm', 0], GAP, ['leftArm', 5], GROUP_GAP,
    ['rightArm', 0], GAP, ['rightArm', 4], GAP, ['rightArm', 1], GAP, ['rightArm', 5]],
  [['leftArm', 2], GAP, ['leftArm', 3], GROUP_GAP, ['rightArm', 2], GAP, ['rightArm', 3]],
  [['leftLeg', 1], GAP, ['leftLeg', 4], GAP, ['leftLeg', 0], GAP, ['leftLeg', 5], GROUP_GAP,
    ['rightLeg', 0], GAP, ['rightLeg', 4], GAP, ['rightLeg', 1], GAP, ['rightLeg', 5]],
  [['leftLeg', 2], GAP, ['leftLeg', 3], GROUP_GAP, ['rightLeg', 2], GAP, ['rightLeg', 3]]
];

let cached: SkinRegion[] | null = null;

function cellWidth(cell: Cell): number {
  return typeof cell === 'number' ? cell : faceSize(cell[0], cell[1], BODY_PART_SIZES)[0];
}

function cellHeight(cell: Cell): number {
  return typeof cell === 'number' ? 0 : faceSize(cell[0], cell[1], BODY_PART_SIZES)[1];
}

/** Unit-space rectangles, cached: the layout is pure and never changes. */
export function buildSkinLayout(): SkinRegion[] {
  if (cached) return cached;
  const widths: number[] = ROWS.map((row) => row.reduce<number>((sum: number, cell: Cell) => sum + cellWidth(cell), 0));
  const heights: number[] = ROWS.map((row) => Math.max(...row.map((cell: Cell) => cellHeight(cell))));
  const totalWidth = Math.max(...widths);
  const totalHeight = heights.reduce((sum, h) => sum + h, 0) + GAP * (ROWS.length - 1);
  const scale = Math.min(1 / totalWidth, 1 / totalHeight);
  const originX = (1 - totalWidth * scale) / 2;
  let y = (1 - totalHeight * scale) / 2;

  const out: SkinRegion[] = [];
  ROWS.forEach((row, index) => {
    let x = originX + ((totalWidth - widths[index]) * scale) / 2;
    for (const cell of row) {
      if (typeof cell === 'number') {
        x += cell * scale;
        continue;
      }
      const [w, h] = faceSize(cell[0], cell[1], BODY_PART_SIZES);
      const u1 = x + w * scale;
      const v1 = 1 - y;
      out.push({
        part: cell[0],
        face: cell[1],
        side: sideOf(cell[0], cell[1]),
        rect: { u0: x, v0: v1 - h * scale, u1, v1 }
      });
      x = u1;
    }
    y += (heights[index] + GAP) * scale;
  });
  cached = out;
  return out;
}

/** Maps one body part's 24 BoxGeometry UV corners into its skin regions. */
export function applySkinUv<T extends THREE.BufferGeometry>(geometry: T, part: HumanoidPart): T {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv || uv.itemSize !== 2 || uv.count < 24) return geometry;
  for (const region of buildSkinLayout()) {
    if (region.part !== part) continue;
    const { u0, v0, u1, v1 } = region.rect;
    const corners: Array<[number, number]> = [[u0, v1], [u1, v1], [u0, v0], [u1, v0]];
    corners.forEach(([u, v], corner) => uv.setXY(region.face * 4 + corner, u, v));
  }
  uv.needsUpdate = true;
  return geometry;
}

/** A 2%-inflated body box carrying the skin texture, inside clothing shells. */
export function createSkinShellGeometry(base: THREE.BufferGeometry, part: HumanoidPart, inflate = 1.02): THREE.BufferGeometry {
  const geometry = base.clone();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, position.getX(i) * inflate, position.getY(i) * inflate, position.getZ(i) * inflate);
  }
  return applySkinUv(geometry, part);
}

/** Draws the artwork with the numbered region guide (numbers stay off the PNG). */
export function drawSkinDraft(ctx: CanvasRenderingContext2D, artwork: CanvasImageSource | null, size = SKIN_TEMPLATE_SIZE): void {
  ctx.clearRect(0, 0, size, size);
  if (artwork) ctx.drawImage(artwork, 0, 0, size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  buildSkinLayout().forEach((region, index) => {
    const { u0, v0, u1, v1 } = region.rect;
    const x = u0 * size;
    const y = (1 - v1) * size;
    const w = (u1 - u0) * size;
    const h = (v1 - v0) * size;
    if (!artwork) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.lineWidth = Math.max(2, size / 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.setLineDash([size / 128, size / 128]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    const label = String(index + 1);
    ctx.font = `700 ${Math.max(10, Math.min(28, Math.min(w, h) * 0.25))}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, size / 256);
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(label, x + w / 2, y + h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w / 2, y + h / 2);
  });
}
