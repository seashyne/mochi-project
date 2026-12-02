import * as THREE from 'three';

const SOFT_KNEE_LUM = 1.05;
const SOFT_HEADROOM = 0.22;
const SOFT_ROLLOFF = 1.4;

const softBackgroundCache = new WeakMap<THREE.Texture, THREE.Texture>();
const ambientIblCache = new WeakMap<THREE.Texture, THREE.Texture>();

interface RawTextureImage {
  data?: ArrayLike<number>;
  width?: number;
  height?: number;
}

function softCompressLuminance(lum: number, knee: number, headroom: number, rolloff: number): number {
  const excess = lum - knee;
  const compressed = knee + headroom * (excess / (excess + rolloff));
  return compressed / lum;
}

function copyCompressedBuffer(
  src: Uint16Array | Float32Array,
  stride: number,
  knee: number,
  headroom: number,
  rolloff: number
): Uint16Array | Float32Array {
  const isHalf = src instanceof Uint16Array;
  const out = isHalf ? new Uint16Array(src.length) : new Float32Array(src.length);
  const { fromHalfFloat, toHalfFloat } = THREE.DataUtils;

  for (let i = 0; i + 2 < src.length; i += stride) {
    const r = isHalf ? fromHalfFloat(src[i]) : src[i];
    const g = isHalf ? fromHalfFloat(src[i + 1]) : src[i + 1];
    const b = isHalf ? fromHalfFloat(src[i + 2]) : src[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    if (lum > knee && Number.isFinite(lum)) {
      const scale = softCompressLuminance(lum, knee, headroom, rolloff);
      if (isHalf) {
        out[i] = toHalfFloat(r * scale);
        out[i + 1] = toHalfFloat(g * scale);
        out[i + 2] = toHalfFloat(b * scale);
      } else {
        out[i] = r * scale;
        out[i + 1] = g * scale;
        out[i + 2] = b * scale;
      }
    } else {
      out[i] = src[i];
      out[i + 1] = src[i + 1];
      out[i + 2] = src[i + 2];
    }

    if (stride === 4) {
      out[i + 3] = src[i + 3];
    }
  }

  return out;
}

function cloneHdrDataTexture(texture: THREE.Texture, data: Uint16Array | Float32Array, width: number, height: number, stride: number): THREE.DataTexture {
  const pixelFormat: THREE.PixelFormat = stride === 4 ? THREE.RGBAFormat : THREE.RGBFormat;
  const out = new THREE.DataTexture(data, width, height, pixelFormat, texture.type);
  out.mapping = THREE.EquirectangularReflectionMapping;
  out.minFilter = texture.minFilter;
  out.magFilter = texture.magFilter;
  out.wrapS = texture.wrapS;
  out.wrapT = texture.wrapT;
  out.flipY = texture.flipY;
  out.generateMipmaps = false;
  out.colorSpace = texture.colorSpace;
  out.needsUpdate = true;
  return out;
}

function extractRawHdrBuffer(texture: THREE.Texture): { data: Uint16Array | Float32Array; width: number; height: number; stride: number } | null {
  const img = texture.image as RawTextureImage | undefined;
  const data = img?.data;
  const width = img?.width ?? 0;
  const height = img?.height ?? 0;
  if (!data || width <= 0 || height <= 0 || (!(data instanceof Uint16Array) && !(data instanceof Float32Array))) {
    return null;
  }
  const stride = Math.round(data.length / (width * height));
  if (stride !== 3 && stride !== 4) return null;
  return { data, width, height, stride };
}

function measureUpperSkyKnee(
  data: Uint16Array | Float32Array,
  width: number,
  height: number,
  stride: number,
  flipY: boolean,
  ceilingLum: number
): number {
  const isHalf = data instanceof Uint16Array;
  const yStart = flipY ? 0 : Math.floor(height / 2);
  const yEnd = flipY ? Math.floor(height / 2) : height;
  const step = Math.max(1, Math.floor(width / 256));
  let sum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * stride;
      const r = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx]) : data[idx];
      const g = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx + 1]) : data[idx + 1];
      const b = isHalf ? THREE.DataUtils.fromHalfFloat(data[idx + 2]) : data[idx + 2];
      const lum = Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b);
      if (Number.isFinite(lum) && lum <= 2.5) {
        sum += lum;
        count++;
      }
    }
  }
  const avg = count > 0 ? sum / count : ceilingLum;
  return Math.min(ceilingLum, Math.max(0.45, avg * 1.35));
}

/**
 * Returns a cached background-safe copy of an HDR skybox texture with extreme
 * baked solar spikes soft-compressed while leaving sky, clouds, and the raw
 * texture untouched.
 */
export function createSoftBackgroundTexture(texture: THREE.Texture): THREE.Texture {
  const cached = softBackgroundCache.get(texture);
  if (cached) return cached;
  const raw = extractRawHdrBuffer(texture);
  if (!raw) return texture;

  const clampedData = copyCompressedBuffer(raw.data, raw.stride, SOFT_KNEE_LUM, SOFT_HEADROOM, SOFT_ROLLOFF);
  const bgTexture = cloneHdrDataTexture(texture, clampedData, raw.width, raw.height, raw.stride);
  softBackgroundCache.set(texture, bgTexture);
  return bgTexture;
}

/**
 * Returns a cached PMREM-safe copy of an HDR skybox texture with directional
 * baked solar hotspots rolled off to ambient sky luminance so EnvironmentSun
 * remains the sole solar specular light source across all modes.
 */
export function createAmbientIblTexture(texture: THREE.Texture, ceilingLum = 0.65): THREE.Texture {
  const cached = ambientIblCache.get(texture);
  if (cached) return cached;
  const raw = extractRawHdrBuffer(texture);
  if (!raw) return texture;

  const knee = measureUpperSkyKnee(raw.data, raw.width, raw.height, raw.stride, texture.flipY, ceilingLum);
  const iblData = copyCompressedBuffer(raw.data, raw.stride, knee, 0.12, 0.8);
  const iblTexture = cloneHdrDataTexture(texture, iblData, raw.width, raw.height, raw.stride);
  ambientIblCache.set(texture, iblTexture);
  return iblTexture;
}
