// Helpers for Playwright real-browser Studio E2E verification (R1-R4).
// Browser launch, Vite Studio lifecycle, pixel sampling, PNG/HDR fixtures, R2 API mock.

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCHI = path.join(ROOT, 'mochi');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const CHROME_PATHS = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);

export function findChrome() {
  const found = CHROME_PATHS.find((candidate) => fs.existsSync(candidate));
  if (!found) throw new Error('No Chrome/Chromium executable found. Set CHROME_PATH.');
  return found;
}

export async function waitForHttp(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* Server starting */ }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Studio server did not become ready: ${url}`);
}

export function startStudioServer({ port, preview = false }) {
  const args = [VITE_BIN, ...(preview ? ['preview'] : []), '--config', 'vite.studio.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'];
  const child = spawn(process.execPath, args, { cwd: MOCHI, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  return { child, logs: () => output, stop: () => { if (!child.killed) child.kill('SIGTERM'); } };
}

export async function launchBrowser({ useGpu = false } = {}) {
  return chromium.launch({
    executablePath: findChrome(),
    headless: !useGpu,
    env: useGpu ? { ...process.env, DISPLAY: process.env.DISPLAY || ':0' } : undefined,
    args: useGpu
      ? ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist']
      : ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([t, data]);
  let c = 0xffffffff;
  for (let i = 0; i < body.length; i++) {
    c ^= body[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
  return Buffer.concat([len, body, crc]);
}

export function createTinyPngBuffer(r = 64, g = 140, b = 230) {
  const ihdr = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
  const row = Buffer.from([0, r, g, b, r, g, b]);
  const idat = zlib.deflateSync(Buffer.concat([row, row]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

export function createTinyHdrBuffer() {
  const header = Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 2\n', 'ascii');
  const px = Buffer.from([100, 150, 225, 128]);
  return Buffer.concat([header, px, px, px, px]);
}

function normalizeMime(filename, contentType) {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.exr') && (!contentType || contentType === 'application/octet-stream')) return 'image/x-exr';
  if (lower.endsWith('.hdr') && (!contentType || contentType === 'application/octet-stream')) return 'image/vnd.radiance';
  return contentType || 'application/octet-stream';
}

export async function installR2Interceptor(page) {
  const state = { files: new Map(), keys: new Map(), uploads: new Map(), objects: new Map(), drafts: [], requests: [] };
  let seq = 1;
  const user = { id: 'e2e_creator', username: 'e2e_creator', displayName: 'E2E Creator', role: 'creator' };

  await page.addInitScript((u) => {
    try { localStorage.setItem('mochi_auth_token', JSON.stringify({ token: 'e2e_r2_token', user: u })); } catch {}
  }, user);

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const cors = {
      'Access-Control-Allow-Origin': req.headers().origin || '*',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Upload-Token, X-Part-Sha256',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, ETag'
    };
    state.requests.push(`${method} ${pathname}`);
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    const json = (status, body) => route.fulfill({
      status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });

    if (method === 'GET' && pathname === '/api/v1/auth/me') return json(200, { user });

    if (method === 'POST' && pathname === '/api/v1/assets/multipart/create') {
      const body = req.postDataJSON() || {};
      const contentType = normalizeMime(body.filename, body.contentType);
      const n = seq++;
      const assetKey = `assets/uploads/e2e_creator/${n}-${body.filename || 'asset.bin'}`;
      const uploadId = `up_${n}`;
      state.uploads.set(uploadId, { assetKey, filename: body.filename || 'asset.bin', contentType, parts: new Map() });
      return json(200, {
        existing: false, assetKey, publicUrl: `https://assets-game.lenout.com/${assetKey}`,
        uploadId, uploadToken: `tok_${n}`, partSize: 67108864, totalParts: 1, sizeBytes: body.sizeBytes || 0
      });
    }

    if (method === 'PUT' && pathname === '/api/v1/assets/multipart/part') {
      const uploadId = url.searchParams.get('uploadId');
      const partNumber = Number(url.searchParams.get('partNumber') || '1');
      const session = state.uploads.get(uploadId);
      if (!session) return json(404, { error: 'Upload session not found' });
      session.parts.set(partNumber, req.postDataBuffer() || Buffer.alloc(0));
      return json(200, { partNumber, etag: `"etag-${uploadId}-${partNumber}"` });
    }

    if (method === 'POST' && pathname === '/api/v1/assets/multipart/complete') {
      const uploadId = url.searchParams.get('uploadId');
      const session = state.uploads.get(uploadId);
      if (!session) return json(404, { error: 'Upload session not found' });
      const full = Buffer.concat([...session.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b));
      state.objects.set(session.assetKey, { body: full, contentType: session.contentType });
      const fileId = `file_${seq++}`;
      const accessId = `acc_${String(seq++).padStart(20, '0')}`;
      const now = new Date().toISOString();
      const kind = session.contentType.startsWith('image/') ? 'image' : 'other';
      const file = {
        id: fileId, ownerId: user.id, folderId: null, name: session.filename, kind, objectKey: session.assetKey,
        hash: 'e2e', sizeBytes: full.length, contentType: session.contentType, visibility: 'private', createdAt: now, updatedAt: now
      };
      state.files.set(fileId, file);
      state.keys.set(accessId, {
        accessId, fileId, ownerId: user.id, status: 'ready', createdAt: now, name: file.name, kind,
        contentType: file.contentType, objectKey: file.objectKey, visibility: file.visibility,
        url: `https://access-game.lenout.com/api/v1/assets/file/${file.objectKey}`
      });
      return json(200, {
        assetKey: session.assetKey, publicUrl: `https://assets-game.lenout.com/${session.assetKey}`,
        sizeBytes: full.length, contentType: session.contentType, etag: `"etag-${uploadId}"`, registered: true, hashVerified: true
      });
    }

    if (method === 'GET' && pathname === '/api/v1/files') return json(200, { files: [...state.files.values()] });
    if (method === 'GET' && pathname === '/api/v1/files/folders') return json(200, { folders: [] });

    if (method === 'PATCH' && pathname.startsWith('/api/v1/files/')) {
      const id = decodeURIComponent(pathname.slice('/api/v1/files/'.length));
      const file = state.files.get(id);
      if (!file) return json(404, { error: 'Not found' });
      Object.assign(file, req.postDataJSON() || {}, { updatedAt: new Date().toISOString() });
      for (const k of state.keys.values()) {
        if (k.fileId === id) { k.visibility = file.visibility; k.name = file.name; }
      }
      return json(200, { file });
    }

    if (method === 'GET' && pathname === '/api/v1/access/keys') {
      const keys = [...state.keys.values()];
      return json(200, { keys, total: keys.length });
    }

    if (method === 'GET' && pathname.startsWith('/api/v1/access/assets/')) {
      const accessId = decodeURIComponent(pathname.slice('/api/v1/access/assets/'.length));
      const key = state.keys.get(accessId);
      if (!key) return json(404, { error: 'Not found' });
      return json(200, { ...key, sizeBytes: state.files.get(key.fileId)?.sizeBytes ?? 0 });
    }

    if (method === 'GET' && pathname.startsWith('/api/v1/assets/file/')) {
      const key = decodeURIComponent(pathname.slice('/api/v1/assets/file/'.length));
      const stored = state.objects.get(key);
      return route.fulfill({
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': stored?.contentType ?? (key.endsWith('.hdr') ? 'image/vnd.radiance' : 'image/png'),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable'
        },
        body: stored?.body ?? (key.endsWith('.hdr') ? createTinyHdrBuffer() : createTinyPngBuffer())
      });
    }

    if (method === 'POST' && pathname === '/api/v1/games/drafts') {
      const body = req.postDataJSON() || {};
      state.drafts.push(body);
      return json(200, { draft: { id: `draft_${state.drafts.length}`, ...body } });
    }

    return json(200, {});
  });

  return state;
}

export async function sampleCanvasPixels(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box || box.width < 10 || box.height < 10) {
    throw new Error(`Canvas "${selector}" has invalid bounding box: ${JSON.stringify(box)}`);
  }
  const pngBytes = Array.from(await page.screenshot({ type: 'png' }));
  return page.evaluate(async ({ bytes, rect }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const off = document.createElement('canvas');
    off.width = bmp.width;
    off.height = bmp.height;
    const ctx = off.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const sx = Math.max(0, Math.floor(rect.x));
    const sy = Math.max(0, Math.floor(rect.y));
    const sw = Math.min(bmp.width - sx, Math.floor(rect.width));
    const sh = Math.min(bmp.height - sy, Math.floor(rect.height));
    const data = ctx.getImageData(sx, sy, sw, sh).data;
    const step = 4;
    const buckets = new Set();
    let total = 0, whiteout = 0, sig = 0;
    const band = (x0, x1, y0, y1) => {
      let rSum = 0, gSum = 0, bSum = 0, n = 0, blueDom = 0, w = 0;
      for (let py = Math.floor(sh * y0); py < Math.floor(sh * y1); py += step) {
        for (let px = Math.floor(sw * x0); px < Math.floor(sw * x1); px += step) {
          const i = (py * sw + px) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          rSum += r; gSum += g; bSum += b; n++;
          if (b > r + 8) blueDom++;
          if (r >= 245 && g >= 245 && b >= 245) w++;
        }
      }
      return { count: n, avgR: n ? rSum / n : 0, avgG: n ? gSum / n : 0, avgB: n ? bSum / n : 0, blueDominantRatio: n ? blueDom / n : 0, whiteoutRatio: n ? w / n : 0 };
    };
    for (let py = 0; py < sh; py += step) {
      for (let px = 0; px < sw; px += step) {
        const i = (py * sw + px) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        if (r >= 245 && g >= 245 && b >= 245) whiteout++;
        sig = (sig * 31 + r * 3 + g * 5 + b * 7) % 1000000007;
        total++;
      }
    }
    return {
      width: sw, height: sh, totalSamples: total, uniqueBuckets: buckets.size,
      overallWhiteoutRatio: total ? whiteout / total : 1, signature: sig,
      upperBand: band(0.32, 0.72, 0.08, 0.25), centerBand: band(0.25, 0.75, 0.35, 0.75)
    };
  }, { bytes: pngBytes, rect: box });
}
