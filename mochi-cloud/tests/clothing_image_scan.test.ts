// Painted-clothing content scan: PNG structure, embedded text, real pixels.

import { describe, it, expect } from 'vitest';
import { scanClothingImage, isSkinTone } from '../src/services/clothingImageScan';
import { parsePngStructure } from '../src/services/pngChunks';
import { decodePngRgba } from '../src/services/pngPixels';
import { encodePng, textChunk, BLUE, SKIN, TRANSPARENT } from './pngFixture';

const SIZE = 64;
type Pixel = [number, number, number, number];

function solid(pixel: Pixel, extra = {}) {
  return encodePng({ width: SIZE, height: SIZE, pixel: () => pixel, ...extra });
}

describe('png structure and pixels', () => {
  it('walks chunks, collects text and ends at IEND', () => {
    const bytes = solid(BLUE, { extraChunks: [textChunk('Title', 'Sunny Shirt')] });
    const structure = parsePngStructure(bytes);
    expect(structure?.width).toBe(SIZE);
    expect(structure?.chunks.map((c) => c.type)).toEqual(['IHDR', 'tEXt', 'IDAT', 'IEND']);
    expect(structure?.texts[0]).toBe('Title: Sunny Shirt');
    expect(structure?.trailingBytes).toBe(0);
  });

  it('decodes every scanline filter back to the original pixels', async () => {
    const pixel = (x: number, y: number): Pixel => [(x * 4) % 256, (y * 3) % 256, (x + y) % 256, 255];
    const bytes = encodePng({ width: 16, height: 16, pixel, filter: (y) => y % 5 });
    const decoded = await decodePngRgba(bytes, parsePngStructure(bytes)!);
    expect(decoded).not.toBeNull();
    for (const [x, y] of [[0, 0], [5, 3], [15, 15]]) {
      const index = (y * 16 + x) * 4;
      expect(Array.from(decoded!.rgba.subarray(index, index + 4))).toEqual(pixel(x, y));
    }
  });

  it('refuses 16-bit and interlaced images instead of guessing', async () => {
    expect((await scanClothingImage(solid(BLUE, { bitDepth: 16 }))).code).toBe('png-unsupported');
    expect((await scanClothingImage(solid(BLUE, { interlace: 1 }))).code).toBe('png-unsupported');
  });
});

describe('clothing content scan', () => {
  it('passes ordinary artwork and reports its metrics', async () => {
    const result = await scanClothingImage(solid(BLUE));
    expect(result.verdict).toBe('clean');
    expect(result.code).toBeNull();
    expect(result.metrics?.coverage).toBe(1);
    expect(result.metrics?.skinRatio).toBe(0);
    expect(result.metrics?.colorCount).toBe(1);
  });

  it('refuses a fully transparent canvas: nothing was painted', async () => {
    const result = await scanClothingImage(solid(TRANSPARENT));
    expect(result.verdict).toBe('rejected');
    expect(result.code).toBe('empty-artwork');
  });

  it('holds artwork that is overwhelmingly skin-toned for a human moderator', async () => {
    const result = await scanClothingImage(solid(SKIN));
    expect(result.verdict).toBe('flagged');
    expect(result.code).toBe('skin-coverage');
    expect(result.metrics?.skinRatio).toBe(1);
  });

  it('does not hold a garment that merely uses some skin tones', async () => {
    const pixel = (x: number): Pixel => (x % 4 === 0 ? SKIN : BLUE);
    const result = await scanClothingImage(encodePng({ width: SIZE, height: SIZE, pixel }));
    expect(result.verdict).toBe('clean');
    expect(result.metrics?.skinRatio).toBeCloseTo(0.25, 5);
  });

  it('refuses blocked words and scam links hidden in image metadata', async () => {
    const words = await scanClothingImage(solid(BLUE, { extraChunks: [textChunk('Comment', 'Fuck this game')] }));
    expect(words.code).toBe('png-text');
    const link = await scanClothingImage(solid(BLUE, { extraChunks: [textChunk('Comment', 'get free robux-free stuff')] }));
    expect(link.code).toBe('png-text');
    const clean = await scanClothingImage(solid(BLUE, { extraChunks: [textChunk('Title', 'Sunny Shirt')] }));
    expect(clean.verdict).toBe('clean');
  });

  it('refuses data smuggled after IEND and non-PNG bodies', async () => {
    const trailing = await scanClothingImage(solid(BLUE, { trailing: new Uint8Array([0x50, 0x4b, 0x03, 0x04]) }));
    expect(trailing.code).toBe('png-trailing');
    expect((await scanClothingImage(new TextEncoder().encode('not an image'))).code).toBe('not-png');
  });

  it('separates skin tones from saturated cloth colours', () => {
    expect(isSkinTone(224, 172, 105)).toBe(true);
    expect(isSkinTone(120, 72, 48)).toBe(true);
    expect(isSkinTone(40, 90, 200)).toBe(false);
    expect(isSkinTone(250, 250, 250)).toBe(false);
    expect(isSkinTone(20, 20, 20)).toBe(false);
  });
});
