// Browser helpers for the Outfit Studio: decode a creator's PNG, normalise it
// to the clothing template, and draw the numbered region guide over a draft.

import { buildClothingLayout, CLOTHING_TEMPLATE_SIZE, type ClothingSlot } from './clothingTemplate';

export type ClothingImageError = 'not-png' | 'not-square' | 'too-large' | 'decode-failed';

export class ClothingImageValidationError extends Error {
  readonly code: ClothingImageError;

  constructor(code: ClothingImageError) {
    super(code);
    this.name = 'ClothingImageValidationError';
    this.code = code;
  }
}

export const MAX_CLOTHING_SOURCE_BYTES = 16 * 1024 * 1024;
/** Garments must be PNG so they can carry transparent areas. */
export const CLOTHING_MIME = 'image/png';

type DecodedImage = ImageBitmap | HTMLImageElement;

function isPng(file: File): boolean {
  return file.type === CLOTHING_MIME || /\.png$/i.test(file.name || '');
}

function decodeWithElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ClothingImageValidationError('decode-failed'));
    };
    image.src = url;
  });
}

async function decode(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fall through to the <img> decoder used by older browsers.
    }
  }
  return decodeWithElement(file);
}

/** Accepts a square PNG of any size; the caller resamples it to the template. */
export async function loadClothingFile(file: File): Promise<DecodedImage> {
  if (!isPng(file)) throw new ClothingImageValidationError('not-png');
  if (file.size > MAX_CLOTHING_SOURCE_BYTES) throw new ClothingImageValidationError('too-large');
  const image = await decode(file);
  const longest = Math.max(image.width, image.height);
  if (!longest || Math.abs(image.width - image.height) / longest > 0.01) {
    throw new ClothingImageValidationError('not-square');
  }
  return image;
}

/** Resamples artwork onto a square canvas of the template size. */
export function toTemplateCanvas(image: CanvasImageSource, size = CLOTHING_TEMPLATE_SIZE): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ClothingImageValidationError('decode-failed');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, size, size);
  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new ClothingImageValidationError('decode-failed'))), CLOTHING_MIME);
  });
}

/** Saves an empty transparent template for painting in an external editor. */
export function downloadBlankTemplate(): void {
  const canvas = toTemplateCanvas(blankSource());
  void canvasToPngBlob(canvas).then((blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mochi-clothing-template-${CLOTHING_TEMPLATE_SIZE}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function blankSource(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CLOTHING_TEMPLATE_SIZE;
  return canvas;
}

/**
 * Draws the draft artwork with the template regions outlined and numbered. The
 * numbers match the legend rendered next to the canvas, so guide lines never
 * have to be painted over or baked into the uploaded image.
 */
export function drawClothingDraft(
  ctx: CanvasRenderingContext2D,
  slot: ClothingSlot,
  artwork: CanvasImageSource | null,
  size = CLOTHING_TEMPLATE_SIZE
): void {
  ctx.clearRect(0, 0, size, size);
  if (artwork) ctx.drawImage(artwork, 0, 0, size, size);
  const dash = size / 128;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  buildClothingLayout(slot).forEach((region, index) => {
    const { u0, v0, u1, v1 } = region.rect;
    const x = u0 * size;
    const y = (1 - v1) * size;
    const w = (u1 - u0) * size;
    const h = (v1 - v0) * size;
    if (!artwork) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.lineWidth = Math.max(2, size / 512);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.setLineDash([dash, dash]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);

    const label = String(index + 1);
    ctx.font = `700 ${Math.max(12, Math.min(40, Math.min(w, h) * 0.3))}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, size / 256);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.strokeText(label, x + w / 2, y + h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w / 2, y + h / 2);
  });
}
