// Minimal PNG encoder for tests: real chunks, real CRCs, real zlib IDAT, so the
// scanner is exercised against bytes a browser could actually have produced.

import { deflateSync } from 'node:zlib';

const SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const typed = out.subarray(4, 8 + data.length);
  view.setUint32(8 + data.length, crc32(typed));
  return out;
}

export type Pixel = [number, number, number, number];

export interface EncodePngOptions {
  width: number;
  height: number;
  /** Defaults to an opaque blue pixel. */
  pixel?: (x: number, y: number) => Pixel;
  /** PNG scanline filter, per row. Defaults to 0 (None). */
  filter?: (y: number) => number;
  extraChunks?: Array<{ type: string; data: Uint8Array }>;
  trailing?: Uint8Array;
  bitDepth?: number;
  colorType?: number;
  interlace?: number;
}

function applyFilter(row: Uint8Array, prev: Uint8Array, filter: number, bpp: number): Uint8Array {
  const out = new Uint8Array(row.length);
  for (let x = 0; x < row.length; x++) {
    const left = x >= bpp ? row[x - bpp] : 0;
    const up = prev[x];
    const upLeft = x >= bpp ? prev[x - bpp] : 0;
    let predictor = 0;
    if (filter === 1) predictor = left;
    else if (filter === 2) predictor = up;
    else if (filter === 3) predictor = (left + up) >> 1;
    else if (filter === 4) {
      const p = left + up - upLeft;
      const pa = Math.abs(p - left);
      const pb = Math.abs(p - up);
      const pc = Math.abs(p - upLeft);
      predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
    }
    out[x] = (row[x] - predictor) & 0xff;
  }
  return out;
}

/** Encodes an 8-bit RGBA PNG (colour type 6) unless overridden. */
export function encodePng(options: EncodePngOptions): Uint8Array {
  const { width, height } = options;
  const colorType = options.colorType ?? 6;
  const bitDepth = options.bitDepth ?? 8;
  const pixel = options.pixel ?? (() => [40, 90, 200, 255] as Pixel);
  const bpp = 4;
  const rowBytes = width * bpp;

  const raw = new Uint8Array((rowBytes + 1) * height);
  let prev = new Uint8Array(rowBytes);
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(rowBytes);
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixel(x, y);
      row[x * 4] = r; row[x * 4 + 1] = g; row[x * 4 + 2] = b; row[x * 4 + 3] = a;
    }
    const filter = options.filter ? options.filter(y) : 0;
    raw[y * (rowBytes + 1)] = filter;
    raw.set(applyFilter(row, prev, filter, bpp), y * (rowBytes + 1) + 1);
    prev = row;
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = options.interlace ?? 0;

  const parts: Uint8Array[] = [SIGNATURE, chunk('IHDR', ihdr)];
  for (const extra of options.extraChunks ?? []) {
    if (extra.type === 'IEND') continue;
    parts.push(chunk(extra.type, extra.data));
  }
  parts.push(chunk('IDAT', new Uint8Array(deflateSync(raw))));
  parts.push(chunk('IEND', new Uint8Array(0)));
  if (options.trailing) parts.push(options.trailing);

  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

/** tEXt payload: keyword\0text, latin-1. */
export function textChunk(keyword: string, text: string): { type: string; data: Uint8Array } {
  const bytes = new Uint8Array(keyword.length + 1 + text.length);
  for (let i = 0; i < keyword.length; i++) bytes[i] = keyword.charCodeAt(i);
  bytes[keyword.length] = 0;
  for (let i = 0; i < text.length; i++) bytes[keyword.length + 1 + i] = text.charCodeAt(i);
  return { type: 'tEXt', data: bytes };
}

export const TRANSPARENT: Pixel = [0, 0, 0, 0];
export const SKIN: Pixel = [224, 172, 105, 255];
export const BLUE: Pixel = [40, 90, 200, 255];
