// Decodes an 8-bit, non-interlaced PNG to RGBA so the content scanner can look
// at real pixels. Anything else (16-bit, Adam7) is refused with a clear reason
// rather than silently guessed at.

import { inflateZlib } from './pngInflate';
import type { PngStructure } from './pngChunks';

export interface DecodedPng {
  width: number;
  height: number;
  /** RGBA, row-major, top row first. */
  rgba: Uint8Array;
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function isSupportedPng(structure: PngStructure): boolean {
  return structure.bitDepth === 8 && structure.interlace === 0 && CHANNELS[structure.colorType] !== undefined;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Reverses the per-scanline PNG filters in place. */
function unfilter(raw: Uint8Array, rowBytes: number, height: number, bpp: number): Uint8Array {
  const out = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)];
    const src = y * (rowBytes + 1) + 1;
    const dst = y * rowBytes;
    const prev = dst - rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const value = raw[src + x];
      const left = x >= bpp ? out[dst + x - bpp] : 0;
      const up = y > 0 ? out[prev + x] : 0;
      const upLeft = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
      let restored: number;
      switch (filter) {
        case 1: restored = value + left; break;
        case 2: restored = value + up; break;
        case 3: restored = value + ((left + up) >> 1); break;
        case 4: restored = value + paeth(left, up, upLeft); break;
        default: restored = value;
      }
      out[dst + x] = restored & 0xff;
    }
  }
  return out;
}

function chunkPayload(bytes: Uint8Array, structure: PngStructure, type: string): Uint8Array | null {
  for (const chunk of structure.chunks) {
    if (chunk.type === type) return bytes.subarray(chunk.start, chunk.start + chunk.length);
  }
  return null;
}

/** Expands one decoded scanline buffer into RGBA pixels. */
function toRgba(
  lines: Uint8Array,
  structure: PngStructure,
  palette: Uint8Array | null,
  transparency: Uint8Array | null
): Uint8Array {
  const { width, height, colorType } = structure;
  const channels = CHANNELS[colorType];
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * channels;
    const p = i * 4;
    if (colorType === 6) {
      rgba[p] = lines[o]; rgba[p + 1] = lines[o + 1]; rgba[p + 2] = lines[o + 2]; rgba[p + 3] = lines[o + 3];
    } else if (colorType === 2) {
      rgba[p] = lines[o]; rgba[p + 1] = lines[o + 1]; rgba[p + 2] = lines[o + 2]; rgba[p + 3] = 255;
    } else if (colorType === 4) {
      rgba[p] = lines[o]; rgba[p + 1] = lines[o]; rgba[p + 2] = lines[o]; rgba[p + 3] = lines[o + 1];
    } else if (colorType === 0) {
      rgba[p] = lines[o]; rgba[p + 1] = lines[o]; rgba[p + 2] = lines[o]; rgba[p + 3] = 255;
    } else {
      const index = lines[o];
      const base = index * 3;
      rgba[p] = palette ? palette[base] : 0;
      rgba[p + 1] = palette ? palette[base + 1] : 0;
      rgba[p + 2] = palette ? palette[base + 2] : 0;
      rgba[p + 3] = transparency && index < transparency.length ? transparency[index] : 255;
    }
  }
  return rgba;
}

/** Returns null when the PNG cannot be decoded with the supported subset. */
export async function decodePngRgba(bytes: Uint8Array, structure: PngStructure): Promise<DecodedPng | null> {
  if (!isSupportedPng(structure)) return null;
  const inflated = await inflateZlib(structure.idat);
  if (!inflated) return null;
  const channels = CHANNELS[structure.colorType];
  const rowBytes = structure.width * channels;
  if (inflated.length !== (rowBytes + 1) * structure.height) return null;
  const lines = unfilter(inflated, rowBytes, structure.height, channels);
  const palette = structure.colorType === 3 ? chunkPayload(bytes, structure, 'PLTE') : null;
  if (structure.colorType === 3 && !palette) return null;
  const transparency = chunkPayload(bytes, structure, 'tRNS');
  return {
    width: structure.width,
    height: structure.height,
    rgba: toRgba(lines, structure, palette, transparency)
  };
}
