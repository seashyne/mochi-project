// Helpers for Playwright Tier 4 Studio + Player E2E verification (R1-R5).
// Chrome auto-detect, port-safe Vite server lifecycle, WebGL pixel sampling, and DOM helpers.

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCHI = path.join(ROOT, 'mochi');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

export function findChrome() {
  const staticPaths = [
    process.env.CHROME_PATH,
    '/opt/google/chrome/google-chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean);
  const direct = staticPaths.find((candidate) => fs.existsSync(candidate));
  if (direct) return direct;

  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(cacheDir)) {
    const dirs = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      const bin = path.join(cacheDir, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(bin)) return bin;
    }
  }
  throw new Error('No Chrome/Chromium executable found. Set CHROME_PATH.');
}

export function checkPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => {
      srv.close(() => resolve(true));
    });
  });
}

export function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

export async function resolveServerPort(explicitPort) {
  if (explicitPort !== null && explicitPort !== undefined) {
    const free = await checkPortFree(explicitPort);
    if (!free) throw new Error(`Requested port ${explicitPort} is already in use`);
    return explicitPort;
  }
  return findFreePort();
}

export async function waitForHttp(url, timeoutMs = 45000, serverOrChild = null) {
  const child = serverOrChild && 'child' in serverOrChild ? serverOrChild.child : serverOrChild;
  const getLogs = serverOrChild && typeof serverOrChild.logs === 'function' ? serverOrChild.logs : null;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (child && (child.exitCode !== null || child.signalCode !== null)) {
      const tail = getLogs ? getLogs().trim().slice(-800) : '';
      throw new Error(
        `Server exited prematurely (code=${child.exitCode}, signal=${child.signalCode}) before ${url} was ready${tail ? `\nLogs:\n${tail}` : ''}`
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* Server starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const tail = getLogs ? getLogs().trim().slice(-800) : '';
  throw new Error(`Server did not become ready: ${url}${tail ? `\nLogs:\n${tail}` : ''}`);
}

export function startViteApp({ config, port, preview = false, env = {} }) {
  const args = [
    VITE_BIN,
    ...(preview ? ['preview'] : []),
    '--config', config,
    '--port', String(port),
    '--strictPort',
    '--host', '127.0.0.1'
  ];
  const child = spawn(process.execPath, args, {
    cwd: MOCHI,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((r) => child.once('close', r)),
      new Promise((r) => setTimeout(r, 1500))
    ]);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  };
  return { child, logs: () => output, stop };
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
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

export async function sampleCanvasPixels(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box || box.width < 10 || box.height < 10) {
    throw new Error(`Canvas "${selector}" invalid box: ${JSON.stringify(box)}`);
  }
  const pngBytes = Array.from(await page.screenshot({ type: 'png' }));
  return page.evaluate(async ({ bytes, rect }) => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const off = document.createElement('canvas');
    off.width = bmp.width; off.height = bmp.height;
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
          const i = (py * sw + px) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
          rSum += r; gSum += g; bSum += b; n++;
          if (b > r + 8) blueDom++;
          if (r >= 245 && g >= 245 && b >= 245) w++;
        }
      }
      return {
        count: n, avgR: n ? rSum / n : 0, avgG: n ? gSum / n : 0, avgB: n ? bSum / n : 0,
        blueDominantRatio: n ? blueDom / n : 0, whiteoutRatio: n ? w / n : 0
      };
    };
    for (let py = 0; py < sh; py += step) {
      for (let px = 0; px < sw; px += step) {
        const i = (py * sw + px) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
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

export async function assertNoNativeContextMenu(page, targetLocator, label) {
  await page.evaluate(() => {
    window.__e2eCtxEvent = null;
    window.addEventListener('contextmenu', (e) => { window.__e2eCtxEvent = e; }, { capture: true, once: true });
  });
  await targetLocator.click({ button: 'right' });
  await page.waitForTimeout(150);
  const prevented = await page.evaluate(() => (window.__e2eCtxEvent ? window.__e2eCtxEvent.defaultPrevented : null));
  if (prevented !== true) {
    throw new Error(`Native contextmenu not suppressed on ${label} (defaultPrevented=${String(prevented)})`);
  }
}

export async function setCodeMirrorContent(page, code) {
  const cm = page.locator('.cm-editor .cm-content[contenteditable="true"]').first();
  await cm.waitFor({ state: 'visible', timeout: 10000 });
  await cm.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(code);
  await page.waitForTimeout(200);
}
