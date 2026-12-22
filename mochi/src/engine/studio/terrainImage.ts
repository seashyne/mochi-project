import { TERRAIN_MATERIALS, TERRAIN_MATERIAL_COLORS, type TerrainData, type TerrainMaterialId } from './advancedTypes';
import { invokeTauri, isTauri } from '../../native/tauriBridge';
import { getWasmKernel } from '../physics/wasmPhysics';
import { encodeTerrainGrid } from './terrainCodec';

const palette = TERRAIN_MATERIALS.map(id => parseInt(TERRAIN_MATERIAL_COLORS[id].slice(1), 16));
function nearest(pixels: Uint8ClampedArray, i: number) {
  let best = Infinity, index = 0;
  for (let j = 0; j < palette.length; j++) {
    const c = palette[j];
    const distance = (pixels[i] - (c >> 16)) ** 2 + (pixels[i + 1] - (c >> 8 & 255)) ** 2 + (pixels[i + 2] - (c & 255)) ** 2;
    if (distance < best) { index = j; best = distance; }
  }
  return index;
}

const rgb = new Uint8Array(palette.flatMap(c => [c >> 16, c >> 8 & 255, c & 255]));

export function rasterizeWasm(pixels: Uint8ClampedArray, colors: Uint8ClampedArray | undefined, peak: number, base: number) {
  const kernel = getWasmKernel();
  if (!kernel?.rasterize_terrain || rgb.length !== 33 || (colors && colors.length !== pixels.length)) return null;
  const count = pixels.length / 4;
  kernel.scratch_reset();
  const input = kernel.scratch_alloc(pixels.length, 4);
  const color = colors ? kernel.scratch_alloc(colors.length, 4) : 0;
  const table = kernel.scratch_alloc(rgb.length, 4);
  const output = kernel.scratch_alloc(count * 2, 4);
  const bytes = new Uint8Array(kernel.memory.buffer);
  bytes.set(pixels, input);
  bytes.set(rgb, table);
  if (colors) bytes.set(colors, color);
  return kernel.rasterize_terrain(input, color, table, count, peak, base, output) === count
    ? bytes.slice(output, output + count * 2) : null;
}

export function rasterizeReference(pixels: Uint8ClampedArray, colors: Uint8ClampedArray | undefined, peak: number, base: number) {
  const length = pixels.length / 4;
  const result = new Uint8Array(length * 2);
  result.fill(base, length);
  for (let i = 0; i < length; i++) {
    const k = i * 4;
    const gray = (pixels[k] * 54 + pixels[k + 1] * 183 + pixels[k + 2] * 19) / 256;
    result[i] = Math.round(gray * pixels[k + 3] * peak / (255 * 255));
    if (colors?.[k + 3]) result[length + i] = nearest(colors, k);
  }
  return result;
}

export async function terrainFromPixels(width: number, depth: number, cellSize: number, peak: number, material: TerrainMaterialId,
  pixels: Uint8ClampedArray, colors?: Uint8ClampedArray, voxelHeight = 2): Promise<TerrainData> {
  const length = width * depth;
  if (width < 2 || width > 64 || depth < 2 || depth > 64 || pixels.length !== length * 4 ||
    (colors && colors.length !== pixels.length)) throw new RangeError('Invalid terrain raster');
  const base = TERRAIN_MATERIALS.indexOf(material);
  const native = isTauri() ? await invokeTauri<number[]>('mochi_rasterize_terrain', {
    pixels: Array.from(pixels), colors: colors ? Array.from(colors) : [], palette: Array.from(rgb), peak, base
  }).catch(() => null) : null;
  const result = native?.length === length * 2 ? Uint8Array.from(native)
    : rasterizeWasm(pixels, colors, peak, base) ?? rasterizeReference(pixels, colors, peak, base);
  const heights = result.subarray(0, length);
  const materials = result.subarray(length);
  const waterLevel = materials.includes(TERRAIN_MATERIALS.indexOf('water')) ? 2.4 : 0;
  return encodeTerrainGrid({ width, depth, cellSize, voxelHeight, heights, materials, waterLevel });
}

export async function readTerrainImage(file: File, width: number, depth: number) {
  if (file.size > 16 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Unsupported terrain raster');
  }
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = depth;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(image, 0, 0, width, depth);
    return ctx.getImageData(0, 0, width, depth).data;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
