// PNG container parsing for upload-time content scanning: chunk walk, IHDR
// facts, embedded text and anything smuggled after IEND. Pixel decoding lives
// in pngPixels.ts; the policy that judges these facts lives in clothingImageScan.ts.

import { inflateZlib } from './pngInflate';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export interface PngChunk {
  type: string;
  /** Offset of the chunk payload inside the file. */
  start: number;
  length: number;
}

export interface PngStructure {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  chunks: PngChunk[];
  /** Concatenated IDAT payloads, in order. */
  idat: Uint8Array;
  /** Text found in tEXt / zTXt / iTXt chunks, including the keyword. */
  texts: string[];
  /** Bytes after IEND: a PNG must end there. */
  trailingBytes: number;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = start; i < start + length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodeLatin1(bytes: Uint8Array): string {
  return ascii(bytes, 0, bytes.length);
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: false, ignoreBOM: false }).decode(bytes);
  } catch {
    return decodeLatin1(bytes);
  }
}

/** tEXt: keyword\0text. iTXt adds compression flags and language tags. */
function readTextPayload(type: string, payload: Uint8Array): string | null {
  const nul = payload.indexOf(0);
  if (nul < 0) return null;
  const keyword = decodeLatin1(payload.subarray(0, nul));
  if (type === 'tEXt') return `${keyword}: ${decodeLatin1(payload.subarray(nul + 1))}`;
  if (type === 'iTXt') {
    // keyword\0 compressionFlag compressionMethod languageTag\0 translatedKeyword\0 text
    const rest = payload.subarray(nul + 1);
    if (rest.length < 2) return `${keyword}:`;
    const compressed = rest[0] === 1;
    let cursor = 2;
    for (let field = 0; field < 2; field++) {
      while (cursor < rest.length && rest[cursor] !== 0) cursor++;
      cursor++;
    }
    const textBytes = rest.subarray(cursor);
    return `${keyword}: ${compressed ? '' : decodeUtf8(textBytes)}`;
  }
  return `${keyword}:`;
}

/** Walks the chunk list. Returns null when the signature or IHDR is invalid. */
export function parsePngStructure(bytes: Uint8Array): PngStructure | null {
  if (bytes.length < 33) return null;
  if (!SIGNATURE.every((byte, index) => bytes[index] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ascii(bytes, 12, 4) !== 'IHDR' || view.getUint32(8) !== 13) return null;

  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  const interlace = bytes[28];
  if (width === 0 || height === 0) return null;

  const chunks: PngChunk[] = [];
  const idatParts: Uint8Array[] = [];
  const texts: string[] = [];
  let offset = 8;
  let ended = false;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, 4);
    const start = offset + 8;
    if (length > bytes.length - start - 4) return null;
    chunks.push({ type, start, length });
    const payload = bytes.subarray(start, start + length);
    if (type === 'IDAT') idatParts.push(payload);
    if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      const text = readTextPayload(type, payload);
      if (text) texts.push(text);
    }
    offset = start + length + 4;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended) return null;

  let idatLength = 0;
  for (const part of idatParts) idatLength += part.length;
  const idat = new Uint8Array(idatLength);
  let cursor = 0;
  for (const part of idatParts) {
    idat.set(part, cursor);
    cursor += part.length;
  }

  return {
    width, height, bitDepth, colorType, interlace, chunks, idat, texts,
    trailingBytes: Math.max(0, bytes.length - offset)
  };
}

/** zTXt text is zlib-compressed; inflate it so the filter sees the real words. */
export async function expandCompressedText(bytes: Uint8Array, structure: PngStructure): Promise<string[]> {
  const out: string[] = [];
  for (const chunk of structure.chunks) {
    if (chunk.type !== 'zTXt') continue;
    const payload = bytes.subarray(chunk.start, chunk.start + chunk.length);
    const nul = payload.indexOf(0);
    if (nul < 0 || nul + 2 > payload.length) continue;
    const keyword = decodeLatin1(payload.subarray(0, nul));
    const inflated = await inflateZlib(payload.subarray(nul + 2));
    if (inflated) out.push(`${keyword}: ${decodeLatin1(inflated)}`);
  }
  return out;
}
