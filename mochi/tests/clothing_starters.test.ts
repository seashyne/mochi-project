// Starter-template geometry: patterns stay inside the garment faces, so the
// transparent margins and the numbered guide are never painted over.

import { describe, it, expect } from 'vitest';
import {
  CLOTHING_STARTERS,
  checkerCells,
  lowerHalf,
  starterRegions,
  stripeBands
} from '../src/engine/avatar/clothingStarters';
import { buildClothingLayout, CLOTHING_TEMPLATE_SIZE } from '../src/engine/avatar/clothingTemplate';
import { enClothing } from '../src/i18n/locales/enClothing';
import { thClothing } from '../src/i18n/locales/thClothing';
import { jaClothing } from '../src/i18n/locales/jaClothing';
import { zhClothing } from '../src/i18n/locales/zhClothing';
import { idClothing } from '../src/i18n/locales/idClothing';

const within = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x >= b.x - 0.001 && a.y >= b.y - 0.001 &&
  a.x + a.w <= b.x + b.w + 0.001 && a.y + a.h <= b.y + b.h + 0.001;

describe('starter template geometry', () => {
  it('offers five patterns', () => {
    expect([...CLOTHING_STARTERS]).toEqual(['solid', 'stripes', 'checker', 'gradient', 'colorBlock']);
  });

  it('maps every garment face to a pixel rect inside the canvas', () => {
    for (const slot of ['shirt', 'pants'] as const) {
      const regions = starterRegions(slot);
      expect(regions).toHaveLength(buildClothingLayout(slot).length);
      for (const rect of regions) {
        expect(rect.w).toBeGreaterThan(0);
        expect(rect.h).toBeGreaterThan(0);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(CLOTHING_TEMPLATE_SIZE + 0.001);
        expect(rect.y + rect.h).toBeLessThanOrEqual(CLOTHING_TEMPLATE_SIZE + 0.001);
      }
    }
  });

  it('clips stripes, checker cells and colour blocks to their face', () => {
    for (const rect of starterRegions('shirt')) {
      const bands = stripeBands(rect);
      expect(bands.length).toBe(3);
      for (const band of bands) {
        expect(within(band, rect)).toBe(true);
        expect(band.h).toBeGreaterThan(0);
      }
      for (const cell of checkerCells(rect, CLOTHING_TEMPLATE_SIZE / 24)) {
        expect(within(cell, rect)).toBe(true);
      }
      expect(within(lowerHalf(rect), rect)).toBe(true);
    }
  });

  it('leaves room for a name from every language', () => {
    const locales = { en: enClothing, th: thClothing, ja: jaClothing, zh: zhClothing, id: idClothing };
    for (const copy of Object.values(locales)) {
      for (const key of ['starterSolid', 'starterStripes', 'starterChecker', 'starterGradient', 'starterColorBlock', 'baseColor', 'accentColor', 'emptySlotHint', 'paintYourOwn', 'createFirstItem',
      'featuredTitle', 'featuredEmpty', 'featuredEmptyHint', 'featureAction', 'unfeatureAction', 'curationTitle',
      'skinSlot', 'coversSkin', 'headDecalSlot', 'coversHeadDecal', 'wristSlot', 'waistSlot'] as const) {
        expect(copy[key], key).toBeTruthy();
      }
    }
  });
});
