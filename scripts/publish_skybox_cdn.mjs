#!/usr/bin/env node
// Build and upload PureSky 1K HDRI skyboxes from access/HDIs/skybox-1k/ to R2 CDN.
// Verifies every EXR with Three.js EXRLoader, renders ACES-Filmic 256x128 JPG
// preview thumbnails, writes catalog/v1/skyboxes/index.json, and optionally syncs
// changed files to R2 bucket `mochi-assets`.

import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXRLoader } from '../node_modules/three/examples/jsm/loaders/EXRLoader.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'access', 'HDIs', 'skybox-1k');
const STAGE_ROOT = path.join(ROOT, 'mochi-cloud', '.cdn-stage');
const CATALOG_PREFIX = 'catalog/v1/skyboxes';
const CATALOG_DIR = path.join(STAGE_ROOT, CATALOG_PREFIX);
const STATE_FILE = path.join(STAGE_ROOT, '.uploaded-skyboxes-sha.json');
const R2_BUCKET = 'mochi-assets';

const CURATED_META = {
  autumn_field: { label: 'Autumn Field', category: 'day', exposure: 1.0, sunIntensity: 2.0, sunColor: '#fff2d9', ambientIntensity: 0.65, fogColor: '#c4b89f', fogDensity: 0.003 },
  belfast_sunset: { label: 'Belfast Sunset', category: 'sunset', exposure: 1.12, sunIntensity: 1.45, sunColor: '#ffad70', ambientIntensity: 0.58, fogColor: '#d99873', fogDensity: 0.0045 },
  citrus_orchard: { label: 'Citrus Orchard', category: 'day', exposure: 1.0, sunIntensity: 2.25, sunColor: '#fff7e8', ambientIntensity: 0.65, fogColor: '#a8c2da', fogDensity: 0.0025 },
  citrus_orchard_road: { label: 'Orchard Road', category: 'day', exposure: 1.0, sunIntensity: 2.15, sunColor: '#fff5e4', ambientIntensity: 0.68, fogColor: '#afc4d6', fogDensity: 0.0028 },
  kloofendal_48d_partly_cloudy: { label: 'Partly Cloudy', category: 'day', exposure: 1.02, sunIntensity: 1.95, sunColor: '#fff6e8', ambientIntensity: 0.72, fogColor: '#b5c8d9', fogDensity: 0.003 },
  kloofendal_overcast: { label: 'Overcast Sky', category: 'overcast', exposure: 1.08, sunIntensity: 1.25, sunColor: '#eef3f8', ambientIntensity: 0.88, fogColor: '#bac5cf', fogDensity: 0.0055 },
  kloppenheim_06: { label: 'Kloppenheim Twilight', category: 'sunset', exposure: 1.15, sunIntensity: 1.3, sunColor: '#ffa878', ambientIntensity: 0.55, fogColor: '#9c7d8c', fogDensity: 0.0048 },
  overcast_soil: { label: 'Overcast Mist', category: 'overcast', exposure: 1.06, sunIntensity: 1.3, sunColor: '#e9eff5', ambientIntensity: 0.85, fogColor: '#b4c0ca', fogDensity: 0.006 },
  qwantani_dusk_2: { label: 'Qwantani Dusk', category: 'sunset', exposure: 1.18, sunIntensity: 1.15, sunColor: '#ff9666', ambientIntensity: 0.5, fogColor: '#7a637c', fogDensity: 0.005 },
  qwantani_moon_noon: { label: 'Moonlit Horizon', category: 'day', exposure: 1.0, sunIntensity: 2.1, sunColor: '#fff8ec', ambientIntensity: 0.65, fogColor: '#a8c0d8', fogDensity: 0.0025 },
  qwantani_night: { label: 'Qwantani Night', category: 'night', exposure: 1.28, sunIntensity: 0.42, sunColor: '#9bb5eb', ambientIntensity: 0.36, fogColor: '#0e1628', fogDensity: 0.0045 },
  qwantani_sunset: { label: 'Qwantani Sunset', category: 'sunset', exposure: 1.14, sunIntensity: 1.4, sunColor: '#ffab6e', ambientIntensity: 0.56, fogColor: '#d4906c', fogDensity: 0.0045 },
  syferfontein_6d_clear: { label: 'Clear Blue Sky', category: 'day', exposure: 0.98, sunIntensity: 2.4, sunColor: '#ffffff', ambientIntensity: 0.6, fogColor: '#a6c4e0', fogDensity: 0.002 },
  table_mountain_2: { label: 'Table Mountain', category: 'day', exposure: 1.0, sunIntensity: 2.2, sunColor: '#fff6e6', ambientIntensity: 0.66, fogColor: '#aec5da', fogDensity: 0.0026 }
};

function halfToFloat(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? 0 : (s ? -65504 : 65504);
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

function acesTonemapToByte(x) {
  const v = Math.max(0, Number.isFinite(x) ? x : 0);
  const mapped = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
  const srgb = Math.pow(Math.min(1, Math.max(0, mapped)), 1 / 2.2);
  return Math.min(255, Math.max(0, Math.round(srgb * 255)));
}

function makeSlug(fileName) {
  return fileName
    .replace(/_puresky_1k\.exr$/i, '')
    .replace(/\.exr$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function renderPreviewJpg(parsed, exposure, destPath) {
  const outW = 256;
  const outH = 128;
  const srcW = parsed.width;
  const srcH = parsed.height;
  const data = parsed.data;
  const isFloat32 = data instanceof Float32Array;
  const stride = data.length / (srcW * srcH);
  const header = Buffer.from(`P6\n${outW} ${outH}\n255\n`, 'ascii');
  const pixels = Buffer.alloc(outW * outH * 3);

  for (let y = 0; y < outH; y++) {
    // Three.js EXRLoader stores scanlines bottom-up, so flip Y for standard image top-down
    const sy = Math.min(srcH - 1, Math.floor(((outH - 1 - y) / outH) * srcH));
    for (let x = 0; x < outW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / outW) * srcW));
      const si = (sy * srcW + sx) * stride;
      const r = (isFloat32 ? data[si] : halfToFloat(data[si])) * exposure;
      const g = (isFloat32 ? data[si + 1] : halfToFloat(data[si + 1])) * exposure;
      const b = (isFloat32 ? data[si + 2] : halfToFloat(data[si + 2])) * exposure;
      const di = (y * outW + x) * 3;
      pixels[di] = acesTonemapToByte(r);
      pixels[di + 1] = acesTonemapToByte(g);
      pixels[di + 2] = acesTonemapToByte(b);
    }
  }

  const ppm = Buffer.concat([header, pixels]);
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'ppm_pipe', '-i', 'pipe:0', '-q:v', '4', destPath],
    { input: ppm }
  );
  if (res.status !== 0) {
    throw new Error(`ffmpeg preview encode failed: ${res.stderr?.toString()}`);
  }
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 16);
}

function uploadFiles(files, dryRun) {
  let prev = {};
  if (fs.existsSync(STATE_FILE)) {
    try { prev = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { prev = {}; }
  }
  const pending = files
    .map((f) => ({ ...f, digest: sha256(f.path) }))
    .filter((f) => prev[f.key] !== f.digest);

  console.log(`R2 skybox sync: ${pending.length}/${files.length} files changed (bucket=${R2_BUCKET})`);
  if (dryRun || pending.length === 0) return 0;

  const cloudDir = path.join(ROOT, 'mochi-cloud');
  let failures = 0;
  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    let ok = false;
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        execFileSync(
          'npx',
          [
            'wrangler', 'r2', 'object', 'put', `${R2_BUCKET}/${item.key}`,
            '--file', item.path, '--content-type', item.contentType,
            '--cache-control', item.cacheControl, '--remote'
          ],
          { cwd: cloudDir, stdio: 'pipe', env: process.env }
        );
        ok = true;
        break;
      } catch (err) {
        lastErr = err.stderr?.toString() || err.message;
      }
    }
    if (ok) {
      prev[item.key] = item.digest;
      fs.writeFileSync(STATE_FILE, JSON.stringify(prev) + '\n', 'utf8');
      console.log(`  uploaded ${i + 1}/${pending.length} (${item.key})`);
    } else {
      failures++;
      console.error(`  FAILED ${item.key}:`, lastErr);
    }
  }
  return failures ? 1 : 0;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const doUpload = args.has('--upload');
  const dryRun = args.has('--dry-run');

  if (!fs.existsSync(SOURCE_DIR)) {
    console.error(`Missing skybox source dir: ${SOURCE_DIR}`);
    process.exit(1);
  }
  fs.mkdirSync(CATALOG_DIR, { recursive: true });

  const loader = new EXRLoader();
  const files = fs.readdirSync(SOURCE_DIR).filter((f) => f.endsWith('.exr') && !f.includes('(1)')).sort();
  const items = [];
  let totalBytes = 0;

  for (const fileName of files) {
    const slug = makeSlug(fileName);
    const srcPath = path.join(SOURCE_DIR, fileName);
    const outDir = path.join(CATALOG_DIR, slug);
    fs.mkdirSync(outDir, { recursive: true });

    const rawBuf = fs.readFileSync(srcPath);
    const parsed = loader.parse(rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength));
    const meta = CURATED_META[slug] ?? {
      label: slug.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '),
      category: 'day',
      exposure: 1.0,
      sunIntensity: 2.0,
      sunColor: '#fff6e5',
      ambientIntensity: 0.65,
      fogColor: '#a8c0d8',
      fogDensity: 0.0025
    };

    const exrDest = path.join(outDir, 'env.exr');
    const previewDest = path.join(outDir, 'preview.jpg');
    fs.copyFileSync(srcPath, exrDest);
    renderPreviewJpg(parsed, meta.exposure, previewDest);

    totalBytes += fs.statSync(exrDest).size + fs.statSync(previewDest).size;
    items.push({
      id: `cdn:${slug}`,
      slug,
      label: meta.label,
      category: meta.category,
      environment: `/${CATALOG_PREFIX}/${slug}/env.exr`,
      preview: `/${CATALOG_PREFIX}/${slug}/preview.jpg`,
      exposure: meta.exposure,
      sunIntensity: meta.sunIntensity,
      sunColor: meta.sunColor,
      ambientIntensity: meta.ambientIntensity,
      fogColor: meta.fogColor,
      fogDensity: meta.fogDensity
    });
  }

  const indexPath = path.join(CATALOG_DIR, 'index.json');
  fs.writeFileSync(indexPath, JSON.stringify({ version: 1, count: items.length, items }) + '\n', 'utf8');
  console.log(`Staged ${items.length} CDN 1K PureSky HDRIs (${(totalBytes / (1024 * 1024)).toFixed(2)} MB) -> ${indexPath}`);

  if (doUpload || dryRun) {
    const uploadList = [];
    for (const item of items) {
      const slugDir = path.join(CATALOG_DIR, item.slug);
      uploadList.push({
        path: path.join(slugDir, 'env.exr'),
        key: `${CATALOG_PREFIX}/${item.slug}/env.exr`,
        contentType: 'image/x-exr',
        cacheControl: 'public, max-age=31536000, immutable'
      });
      uploadList.push({
        path: path.join(slugDir, 'preview.jpg'),
        key: `${CATALOG_PREFIX}/${item.slug}/preview.jpg`,
        contentType: 'image/jpeg',
        cacheControl: 'public, max-age=31536000, immutable'
      });
    }
    uploadList.push({
      path: indexPath,
      key: `${CATALOG_PREFIX}/index.json`,
      contentType: 'application/json',
      cacheControl: 'public, max-age=300, stale-while-revalidate=3600'
    });
    process.exit(uploadFiles(uploadList, dryRun));
  }
}

main();
