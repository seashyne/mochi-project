// Content scan for creator-painted clothing. Dimensions and format were already
// checked at the door; this looks at what is actually inside the image.
//
// It is a deterministic pre-filter, not an ML classifier: hard failures are
// refused outright, soft signals hold the garment for a human moderator. No
// pixels leave our infrastructure and no third-party service is called.

import { checkPublishText } from './displayNamePolicy';
import { expandCompressedText, parsePngStructure, type PngStructure } from './pngChunks';
import { decodePngRgba, isSupportedPng } from './pngPixels';

export type ClothingScanVerdict = 'clean' | 'flagged' | 'rejected';

/** Stable codes the client maps to its own copy (clothing i18n domain). */
export type ClothingScanCode =
  | 'not-png'
  | 'png-unsupported'
  | 'png-trailing'
  | 'png-text'
  | 'decode-failed'
  | 'empty-artwork'
  | 'skin-coverage';

export interface ClothingScanMetrics {
  width: number;
  height: number;
  /** Share of pixels the creator painted (alpha >= 16). */
  coverage: number;
  /** Share of painted pixels that read as a skin tone. */
  skinRatio: number;
  /** Distinct colours after quantising to 5 bits per channel. */
  colorCount: number;
}

export interface ClothingScanResult {
  verdict: ClothingScanVerdict;
  code: ClothingScanCode | null;
  reason: string | null;
  metrics: ClothingScanMetrics | null;
}

/** A garment must paint at least this share of the canvas to be content. */
export const MIN_COVERAGE = 0.005;
/** Flesh-toned artwork is held for review only above both of these. */
export const SKIN_RATIO_HOLD = 0.75;
export const SKIN_COVERAGE_HOLD = 0.6;

function reject(code: ClothingScanCode, reason: string): ClothingScanResult {
  return { verdict: 'rejected', code, reason, metrics: null };
}

/**
 * Classic RGB skin-tone rules, widened for deeper tones. Deliberately loose:
 * a false positive costs a moderator a glance, a false negative ships nudity.
 */
export function isSkinTone(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (r <= g || r <= b || max - min <= 15) return false;
  const light = r > 95 && g > 40 && b > 20 && r - g > 15;
  const deep = r > 60 && g > 30 && b > 15 && r - b > 25 && r - g > 10 && g > b;
  return light || deep;
}

function measure(rgba: Uint8Array, width: number, height: number): ClothingScanMetrics {
  const buckets = new Uint8Array(32768);
  let painted = 0;
  let skin = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 16) continue;
    painted++;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    if (isSkinTone(r, g, b)) skin++;
    buckets[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)] = 1;
  }
  let colorCount = 0;
  for (let i = 0; i < buckets.length; i++) colorCount += buckets[i];
  const total = width * height;
  return {
    width,
    height,
    coverage: painted / total,
    skinRatio: painted > 0 ? skin / painted : 0,
    colorCount
  };
}

async function collectText(bytes: Uint8Array, structure: PngStructure): Promise<string> {
  const compressed = await expandCompressedText(bytes, structure);
  return [...structure.texts, ...compressed].join('\n').slice(0, 4000);
}

/** Inspects the real bytes of a painted garment. Never throws. */
export async function scanClothingImage(
  bytes: Uint8Array,
  options: { allowSkinTones?: boolean } = {}
): Promise<ClothingScanResult> {
  const structure = parsePngStructure(bytes);
  if (!structure) return reject('not-png', 'Body is not a valid PNG');
  if (structure.trailingBytes > 0) {
    return reject('png-trailing', 'PNG carries data after IEND');
  }
  if (!isSupportedPng(structure)) {
    return reject('png-unsupported', 'Export the artwork as an 8-bit, non-interlaced PNG');
  }

  const embedded = await collectText(bytes, structure);
  if (embedded.trim()) {
    const textError = checkPublishText('artwork', embedded);
    if (textError) return reject('png-text', 'Image metadata contains blocked text or links');
  }

  const decoded = await decodePngRgba(bytes, structure);
  if (!decoded) return reject('decode-failed', 'PNG pixel data could not be decoded');

  const metrics = measure(decoded.rgba, decoded.width, decoded.height);
  if (metrics.coverage < MIN_COVERAGE) {
    return { verdict: 'rejected', code: 'empty-artwork', reason: 'Artwork is fully transparent', metrics };
  }
  // A full-body skin is intentionally flesh-toned; the heuristic applies to
  // garments only, not to the one slot whose whole purpose is a body texture.
  if (!options.allowSkinTones && metrics.skinRatio >= SKIN_RATIO_HOLD && metrics.coverage >= SKIN_COVERAGE_HOLD) {
    return { verdict: 'flagged', code: 'skin-coverage', reason: 'Artwork is mostly skin-toned; held for review', metrics };
  }
  return { verdict: 'clean', code: null, reason: null, metrics };
}
