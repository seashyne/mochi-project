// Client render benchmark: loads a fixed chunked world in a real browser and
// reports what the culling passes change.
//
// Draw calls and triangle counts are exact and hardware independent. Frame time is
// reported too, but a headless browser rasterises in software (SwiftShader), so that
// column describes the CPU rasteriser - it is not a frame-rate result and must not
// be quoted as one.
//
// Run from the repo root: npm run benchmark:client

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCHI = path.join(ROOT, 'mochi');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PORT = 5193;
const runtimeBenchmark = process.argv.includes('--runtime');
const pageName = runtimeBenchmark ? 'runtime.html' : 'index.html';
const URL = `http://127.0.0.1:${PORT}/benchmark/${pageName}`;

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean);

function findChrome() {
  const found = CHROME_PATHS.find((candidate) => fs.existsSync(candidate));
  if (!found) throw new Error('No Chrome or Edge executable found. Set CHROME_PATH.');
  return found;
}

async function waitForHttp(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Dev server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Dev server did not become ready: ${url}`);
}

function startDevServer() {
  const child = spawn(
    process.execPath,
    [VITE_BIN, '--config', 'vite.player.config.ts', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { cwd: MOCHI, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  return { child, logs: () => logs };
}

function formatRow(label, before, after, digits = 0) {
  const delta = after - before;
  const share = before > 0 ? ` (${((delta / before) * 100).toFixed(1)}%)` : '';
  return `  ${label.padEnd(12)} ${before.toFixed(digits).padStart(9)} -> ${after.toFixed(digits).padStart(9)}${share}`;
}

async function main() {
  const useGpu = process.argv.includes('--gpu');
  const chrome = findChrome();
  const server = startDevServer();
  let browser;

  try {
    await waitForHttp(URL);
    console.log(`Browser: ${chrome}`);
    console.log(`Mode:    ${useGpu ? 'hardware-gpu (DISPLAY=:0)' : 'headless (SwiftShader)'}`);
    console.log(`Page:    ${URL}\n`);

    browser = await chromium.launch({
      executablePath: chrome,
      headless: !useGpu,
      env: useGpu ? { ...process.env, DISPLAY: process.env.DISPLAY || ':0' } : undefined,
      args: useGpu
        ? ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist']
        : ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (error) => console.error(`page error: ${error.message}`));

    await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(
      runtime => Boolean((runtime ? window.__mochiRuntimeBenchmark : window.__mochiBenchmark)?.done),
      runtimeBenchmark,
      { timeout: 180000 }
    );

    const outcome = await page.evaluate(runtime =>
      runtime ? window.__mochiRuntimeBenchmark : window.__mochiBenchmark, runtimeBenchmark);
    if (!outcome || outcome.error) {
      throw new Error(outcome?.error ?? 'benchmark produced no result');
    }

    const result = outcome.result;
    if (runtimeBenchmark) {
      console.log('CPU duration per stage in milliseconds, excluding GPU rasterization');
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    console.log('Fixed 6x6 room world, one chunk per room\n');
    console.log(`  renderer    ${result.renderer}`);
    console.log(`  chunks      ${result.chunks}`);
    console.log(`  objects     ${result.objects}`);
    console.log(`  occluders   ${result.occluders}\n`);

    let regressed = false;
    for (const viewpoint of result.viewpoints) {
      console.log(`  ${viewpoint.name}: ${viewpoint.occluded.toFixed(0)} of ${viewpoint.targets} targets occluded`);
      console.log(`  ${''.padEnd(12)}   ${'without'.padStart(9)}   ${'with'.padStart(9)}`);
      console.log(formatRow('draw calls', viewpoint.withoutOcclusion.drawCalls, viewpoint.withOcclusion.drawCalls));
      console.log(formatRow('triangles', viewpoint.withoutOcclusion.triangles, viewpoint.withOcclusion.triangles));
      console.log(formatRow('submit ms', viewpoint.withoutOcclusion.submitMs, viewpoint.withOcclusion.submitMs, 3));
      console.log(`  pass cost    rebuild ${viewpoint.rebuildMs.toFixed(3)} ms, test ${viewpoint.testMs.toFixed(3)} ms per frame\n`);
      if (viewpoint.withOcclusion.drawCalls > viewpoint.withoutOcclusion.drawCalls + 0.001) {
        regressed = true;
      }
    }

    if (result.crowd30) {
      const c = result.crowd30;
      console.log(`  crowd30 (Gate G2): ${c.players} animated avatars`);
      console.log(`    draw calls ${c.drawCalls.toFixed(0)}, triangles ${c.triangles.toFixed(0)}`);
      console.log(`    rAF FPS    ${c.fps.toFixed(1)} fps (median ${c.medianFrameMs.toFixed(2)} ms, p95 ${c.p95FrameMs.toFixed(2)} ms)`);
      console.log(`    CPU submit median ${c.medianSubmitMs.toFixed(3)} ms, p95 ${c.p95SubmitMs.toFixed(3)} ms\n`);
    }

    console.log(
      useGpu
        ? '  Hardware GPU run completed (verify renderer line above is not SwiftShader).'
        : '  submit ms is CPU command submission, not frame rate: the headless\n  browser rasterises in software (SwiftShader). Draw calls and triangle\n  counts are exact and hardware independent.'
    );

    if (regressed) {
      console.error('\nFAILED: the occlusion pass increased draw calls');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`\nBenchmark ERROR: ${error instanceof Error ? error.message : String(error)}`);
    const logs = server.logs().trim();
    if (logs) console.error(`dev server log: ${logs.slice(-800)}`);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.child.kill('SIGTERM');
  }
}

main();
