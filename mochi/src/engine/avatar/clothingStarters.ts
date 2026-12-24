// Starter templates for the Outfit Studio: procedural patterns painted inside
// the garment regions, so a creator can publish something real in one click and
// then keep editing it. These are drawing starting points, never catalog rows.

import { buildClothingLayout, CLOTHING_TEMPLATE_SIZE, type ClothingSlot } from './clothingTemplate';
import { buildSkinLayout, SKIN_TEMPLATE_SIZE } from './skinTemplate';
import { buildHeadDecalLayout } from './headDecalTemplate';

export type ClothingStarterId = 'solid' | 'stripes' | 'checker' | 'gradient' | 'colorBlock';
export type StudioSlot = ClothingSlot | 'skin' | 'headDecal';

export const CLOTHING_STARTERS: ReadonlyArray<ClothingStarterId> = ['solid', 'stripes', 'checker', 'gradient', 'colorBlock'];

export interface StarterPalette {
  base: string;
  accent: string;
}

export const DEFAULT_STARTER_PALETTE: StarterPalette = { base: '#3b82f6', accent: '#f8fafc' };

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Garment (or full-body skin) faces in template pixels. Margins stay clear. */
export function starterRegions(slot: StudioSlot, size = CLOTHING_TEMPLATE_SIZE): PixelRect[] {
  const regions = slot === 'skin'
    ? buildSkinLayout().map((region) => region.rect)
    : slot === 'headDecal'
      ? buildHeadDecalLayout().map((region) => region.rect)
      : buildClothingLayout(slot).map((region) => region.rect);
  return regions.map((rect) => ({
    x: rect.u0 * size,
    y: (1 - rect.v1) * size,
    w: (rect.u1 - rect.u0) * size,
    h: (rect.v1 - rect.v0) * size
  }));
}

/** Horizontal bands, alternating base and accent, clipped to one face. */
export function stripeBands(rect: PixelRect, count = 6): PixelRect[] {
  const bands: PixelRect[] = [];
  const step = rect.h / count;
  for (let i = 0; i < count; i += 2) {
    bands.push({ x: rect.x, y: rect.y + i * step, w: rect.w, h: Math.min(step, rect.h - i * step) });
  }
  return bands;
}

/** Checker cells of roughly `cell` pixels, clipped to the face edges. */
export function checkerCells(rect: PixelRect, cell = 48): PixelRect[] {
  const cells: PixelRect[] = [];
  const cols = Math.max(1, Math.round(rect.w / cell));
  const rows = Math.max(1, Math.round(rect.h / cell));
  const cw = rect.w / cols;
  const ch = rect.h / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if ((row + col) % 2 === 0) continue;
      cells.push({ x: rect.x + col * cw, y: rect.y + row * ch, w: cw, h: ch });
    }
  }
  return cells;
}

/** The lower half of a face, used by the colour-block starter. */
export function lowerHalf(rect: PixelRect): PixelRect {
  return { x: rect.x, y: rect.y + rect.h / 2, w: rect.w, h: rect.h / 2 };
}

function fill(ctx: CanvasRenderingContext2D, rect: PixelRect, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
}

/** Paints one starter onto a fresh template-sized canvas. */
export function paintClothingStarter(
  slot: StudioSlot,
  starter: ClothingStarterId,
  palette: StarterPalette = DEFAULT_STARTER_PALETTE,
  size = slot === 'skin' || slot === 'headDecal' ? SKIN_TEMPLATE_SIZE : CLOTHING_TEMPLATE_SIZE
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  for (const rect of starterRegions(slot, size)) {
    fill(ctx, rect, palette.base);
    if (starter === 'stripes') {
      for (const band of stripeBands(rect)) fill(ctx, band, palette.accent);
    } else if (starter === 'checker') {
      for (const cell of checkerCells(rect, size / 24)) fill(ctx, cell, palette.accent);
    } else if (starter === 'colorBlock') {
      fill(ctx, lowerHalf(rect), palette.accent);
    } else if (starter === 'gradient') {
      const gradient = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
      gradient.addColorStop(0, palette.base);
      gradient.addColorStop(1, palette.accent);
      ctx.fillStyle = gradient;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
  }
  return canvas;
}
