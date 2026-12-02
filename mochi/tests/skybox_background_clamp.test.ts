import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { createSoftBackgroundTexture } from '../src/engine/environment/skyboxBackgroundClamp';
import { computeHdrIblScale } from '../src/engine/environment/SceneEnvironment';
import { CelestialSky } from '../src/engine/environment/celestialSky';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

function measureLuminanceStats(texture: THREE.Texture) {
  const img = texture.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const data = img.data;
  const isHalf = data instanceof Uint16Array;
  const stride = Math.round(data.length / (img.width * img.height));
  let maxLum = 0;
  let sampleMidLum = 0;
  let foundMid = false;

  for (let i = 0; i + 2 < data.length; i += stride) {
    const r = isHalf ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i];
    const g = isHalf ? THREE.DataUtils.fromHalfFloat(data[i + 1]) : data[i + 1];
    const b = isHalf ? THREE.DataUtils.fromHalfFloat(data[i + 2]) : data[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum > maxLum) maxLum = lum;
    if (!foundMid && lum >= 0.45 && lum <= 0.95) {
      sampleMidLum = lum;
      foundMid = true;
    }
  }
  return { maxLum, sampleMidLum, foundMid };
}

describe('Single-sun EXR background clamp and celestial visibility', () => {
  const loader = new EXRLoader();

  it.each(['day_clear', 'day_bright', 'day_haze'])(
    'soft-clamps baked solar spikes in %s/env.exr while preserving IBL scale and clouds',
    (preset) => {
      const exrPath = resolve(process.cwd(), `public/skyboxes/${preset}/env.exr`);
      const parsed = loader.parse(toArrayBuffer(readFileSync(exrPath)));
      const tex = new THREE.DataTexture(
        parsed.data,
        parsed.width,
        parsed.height,
        parsed.format,
        parsed.type
      );
      tex.needsUpdate = true;

      const rawStats = measureLuminanceStats(tex);
      const rawIblScale = computeHdrIblScale(tex, 'exr');
      expect(rawStats.maxLum).toBeGreaterThan(1000);

      const softTex = createSoftBackgroundTexture(tex);
      expect(softTex).not.toBe(tex);
      expect(createSoftBackgroundTexture(tex)).toBe(softTex);

      const softStats = measureLuminanceStats(softTex);
      expect(softStats.maxLum).toBeLessThanOrEqual(1.3);
      expect(softStats.maxLum).toBeGreaterThan(1.0);

      // Verify raw HDR texture was never mutated (PMREM & HDR scale stay identical)
      const afterRawStats = measureLuminanceStats(tex);
      expect(afterRawStats.maxLum).toBeCloseTo(rawStats.maxLum, 1);
      if (rawStats.foundMid && softStats.foundMid) {
        expect(softStats.sampleMidLum).toBeCloseTo(rawStats.sampleMidLum, 2);
      }

      const iblScale = computeHdrIblScale(tex, 'exr');
      expect(iblScale).toBeCloseTo(rawIblScale, 6);
      expect(iblScale).toBeGreaterThanOrEqual(0.24);
      expect(iblScale).toBeLessThan(0.8);
    }
  );

  it('hides procedural sun sprite/halo only on custom full-override skyboxes', () => {
    const sky = new CelestialSky(new THREE.Scene());

    sky.apply(STARTER_ENVIRONMENT, '', true);
    expect(sky.sunSprite.visible).toBe(true);
    expect(sky.sunHalo.visible).toBe(true);

    sky.apply(
      {
        ...STARTER_ENVIRONMENT,
        customSkyboxUrl: 'https://cdn.example.com/custom.hdr'
      },
      '',
      true
    );
    expect(sky.sunSprite.visible).toBe(false);
    expect(sky.sunHalo.visible).toBe(false);

    sky.dispose();
  });
});
