// Real-browser Playwright verification runner for Mochi Studio (R1-R4, S1-S5).
// Usage: node scripts/e2e_studio_r1_r4.mjs [--preview] [--gpu] [--port 5194] [--live-url <url>]

import {
  createTinyHdrBuffer,
  createTinyPngBuffer,
  installR2Interceptor,
  launchBrowser,
  sampleCanvasPixels,
  startStudioServer,
  waitForHttp
} from './e2e_studio_r1_r4_helpers.mjs';

function parseArgs(argv) {
  const opts = { preview: false, gpu: false, port: 5194, liveUrl: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preview') opts.preview = true;
    else if (a === '--gpu') opts.gpu = true;
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (a === '--live-url' && argv[i + 1]) opts.liveUrl = argv[++i];
  }
  return opts;
}

async function runScenario(name, fn) {
  try {
    const detail = await fn();
    console.log(`[PASS] ${name}: ${detail}`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[FAIL] ${name}: ${msg}`);
    return false;
  }
}

function boxesOverlap(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseUrl = opts.liveUrl || `http://127.0.0.1:${opts.port}/`;
  const server = opts.liveUrl ? null : startStudioServer({ port: opts.port, preview: opts.preview });
  let browser;
  const pageErrors = [];
  const consoleErrors = [];

  try {
    if (server) await waitForHttp(baseUrl);
    browser = await launchBrowser({ useGpu: opts.gpu });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const r2State = opts.liveUrl ? null : await installR2Interceptor(page);
    console.log(`Target: ${baseUrl} (${opts.liveUrl ? 'live' : opts.preview ? 'preview' : 'dev'}, ${opts.gpu ? 'gpu' : 'swiftshader'})`);

    const results = [];

    // S1: R1 Lighting & Sky Pixel Inspection
    results.push(await runScenario('S1 (R1 Lighting & Sky)', async () => {
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.locator('[data-testid="use-template-btn-obby"]').waitFor({ state: 'visible', timeout: 30000 });
      await page.locator('[data-testid="use-template-btn-obby"]').click();
      await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 30000 });
      await page.locator('[aria-label="Explorer"] [data-part-id]').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(2200);

      const px = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
      const u = px.upperBand;
      const summary = `buckets=${px.uniqueBuckets}, upperRGB=(${u.avgR.toFixed(0)},${u.avgG.toFixed(0)},${u.avgB.toFixed(0)}), blueDom=${(u.blueDominantRatio * 100).toFixed(1)}%, whiteout=${(px.overallWhiteoutRatio * 100).toFixed(1)}%`;
      if (px.uniqueBuckets < 4) throw new Error(`Canvas appears blank (${summary})`);
      if (px.overallWhiteoutRatio > 0.6 || px.centerBand.whiteoutRatio > 0.6) {
        throw new Error(`Severe whiteout overexposure detected (${summary})`);
      }
      if (u.avgB <= u.avgR || u.blueDominantRatio < 0.2) {
        throw new Error(`Missing blue sky in upper viewport (${summary})`);
      }
      return summary;
    }));

    // S2: R2 Camera Controls
    results.push(await runScenario('S2 (R2 Camera Controls)', async () => {
      const errStart = pageErrors.length;
      const canvas = page.locator('canvas.cursor-crosshair').first();
      const box = await canvas.boundingBox();
      if (!box) throw new Error('Builder canvas missing');
      const before = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
      const cx = box.x + box.width * 0.5;
      const cy = box.y + box.height * 0.5;

      // Right-drag orbit/look (including upward look)
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(cx + 120, cy - 60, { steps: 8 });
      await page.mouse.move(cx + 150, cy + 50, { steps: 8 });
      await page.mouse.up({ button: 'right' });

      // Middle-drag pan & wheel zoom
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(cx - 70, cy + 25, { steps: 6 });
      await page.mouse.up({ button: 'middle' });
      await page.mouse.wheel(0, -280);

      // Camera view preset, Focus F, Flycam WASD
      await page.locator('[data-testid="viewport-camera-views-btn"]').click();
      await page.locator('button:has-text("iso")').first().click();
      await page.mouse.click(cx, cy);
      await page.keyboard.press('KeyF');
      const flyBtn = page.locator('button[title="Fly camera: WASD + Q/E"]');
      await flyBtn.click();
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(200);
      await page.keyboard.up('KeyW');
      await flyBtn.click();
      await page.waitForTimeout(350);

      const after = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
      if (pageErrors.length > errStart) throw new Error(`Page error during camera ops: ${pageErrors.slice(errStart).join('; ')}`);
      if (after.uniqueBuckets < 4) throw new Error('Canvas blank after camera operations');
      if (after.signature === before.signature) throw new Error('Canvas pixels did not change after orbit/pan/zoom/view');
      return `pixelSig ${before.signature} -> ${after.signature}, buckets=${after.uniqueBuckets}`;
    }));

    // S3: R2 Object Placement, Grouping & Multi-Select
    results.push(await runScenario('S3 (R2 Placement, Multi-Select & Group)', async () => {
      const partRows = page.locator('[aria-label="Explorer"] [data-part-id]');
      const initialCount = await partRows.count();

      await page.locator('[data-testid="studio-rail-insert"]').click();
      await page.locator('button:has-text("Cube Block")').first().click();
      await page.waitForTimeout(200);
      const afterInsert = await partRows.count();
      if (afterInsert <= initialCount) throw new Error(`Insert Cube Block did not add part (${initialCount} -> ${afterInsert})`);

      await page.locator('[data-testid="studio-rail-map"]').click();
      await page.locator('button:has-text("Floor Slab")').first().click();
      const box = await page.locator('canvas.cursor-crosshair').first().boundingBox();
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.65);
      await page.waitForTimeout(250);
      const exitBtn = page.locator('button:has-text("Exit Place")');
      if (await exitBtn.isVisible().catch(() => false)) await exitBtn.click();
      else await page.keyboard.press('Escape');

      const afterKit = await partRows.count();
      if (afterKit <= afterInsert) throw new Error(`Map Kit stamp did not add part (${afterInsert} -> ${afterKit})`);

      // Multi-select last two rows via Shift+click and Group
      await partRows.nth(afterKit - 2).click();
      await partRows.nth(afterKit - 1).click({ modifiers: ['Shift'] });
      await page.waitForTimeout(150);
      const groupBtn = page.locator('[aria-label="Explorer"] button:has-text("Group")');
      if (!(await groupBtn.isVisible().catch(() => false))) {
        throw new Error('Group button not visible after Shift+click multi-select');
      }
      await groupBtn.click();
      await page.waitForTimeout(250);

      const ungroupVisible = await page.locator('[aria-label="Explorer"] button:has-text("Ungroup")').isVisible().catch(() => false);
      if (!ungroupVisible) throw new Error('Model group was not created/selected (Ungroup button missing)');

      await page.locator('button[title="Translate Gizmo [W]"]').click();
      const stillSelected = await page.locator('[aria-label="Explorer"] button:has-text("Ungroup")').isVisible().catch(() => false);
      if (!stillSelected) throw new Error('Selection lost after clicking Translate Gizmo [W]');

      return `parts ${initialCount} -> ${afterInsert} -> ${afterKit}, grouped Model + Translate gizmo active`;
    }));

    // S4: R2 Obby Playtest & HUD/Render Verification
    results.push(await runScenario('S4 (R2 Obby Playtest)', async () => {
      const errStart = pageErrors.length;
      await page.locator('[data-testid="studio-topbar-play"]').click();
      const stopBtn = page.locator('[aria-label="Stop playtest"]');
      await stopBtn.waitFor({ state: 'visible', timeout: 15000 });
      const playCanvas = page.locator('canvas.touch-none').first();
      await playCanvas.waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('text=Playing').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => null);
      await page.waitForTimeout(1200);

      const canvasBox = await playCanvas.boundingBox();
      const stopBox = await stopBtn.boundingBox();
      const respawnBox = await page.locator('[aria-label="Respawn character"]').boundingBox();
      if (!canvasBox || canvasBox.width < 300 || canvasBox.height < 200) {
        throw new Error(`Playtest canvas collapsed: ${JSON.stringify(canvasBox)}`);
      }
      if (boxesOverlap(stopBox, respawnBox)) {
        throw new Error('Playtest top-left and top-right controls overlap');
      }

      const px = await sampleCanvasPixels(page, 'canvas.touch-none');
      if (px.uniqueBuckets < 3) throw new Error(`Playtest canvas blank (buckets=${px.uniqueBuckets})`);
      if (px.overallWhiteoutRatio > 0.6) {
        throw new Error(`Playtest whiteout overexposure (${(px.overallWhiteoutRatio * 100).toFixed(1)}%)`);
      }

      await page.mouse.click(canvasBox.x + canvasBox.width * 0.5, canvasBox.y + canvasBox.height * 0.5);
      await page.keyboard.down('KeyW');
      await page.keyboard.press('Space');
      await page.waitForTimeout(1100);
      await page.keyboard.up('KeyW');

      await stopBtn.click();
      await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 15000 });
      if (pageErrors.length > errStart) throw new Error(`Playtest page error: ${pageErrors.slice(errStart).join('; ')}`);

      return `canvas=${canvasBox.width.toFixed(0)}x${canvasBox.height.toFixed(0)}, buckets=${px.uniqueBuckets}, whiteout=${(px.overallWhiteoutRatio * 100).toFixed(1)}%, clean stop`;
    }));

    // S5: R3/R4 Custom Skybox & Custom PBR R2 Upload UI Flow
    results.push(await runScenario('S5 (R3/R4 Custom Skybox & PBR R2 UI)', async () => {
      await page.locator('[aria-label="Explorer"] [data-service-id="sky"]').click();
      await page.waitForTimeout(200);
      const skyInput = page.locator('input[type="file"][accept*=".hdr"], input[type="file"][accept*=".exr"], [data-testid="custom-skybox-file-input"]').first();
      const hasSkyUi = (await skyInput.count()) > 0;

      const partRow = page.locator('[aria-label="Explorer"] [data-part-id]').first();
      if ((await partRow.count()) > 0) await partRow.click();
      await page.locator('[data-testid="studio-rail-materials"]').click();
      await page.waitForTimeout(200);
      const pbrInput = page.locator('[data-testid^="custom-pbr-"] input[type="file"], input[type="file"][accept*="image"]').first();
      const hasPbrUi = (await pbrInput.count()) > 0;

      if (!hasSkyUi && !hasPbrUi) {
        throw new Error('M41 Custom Skybox/PBR UI controls not yet present');
      }

      if (hasSkyUi) {
        await page.locator('[aria-label="Explorer"] [data-service-id="sky"]').click();
        await skyInput.setInputFiles({ name: 'e2e_sky.hdr', mimeType: '', buffer: createTinyHdrBuffer() });
        await page.waitForTimeout(1000);
      }
      if (hasPbrUi) {
        await pbrInput.setInputFiles({ name: 'e2e_albedo.png', mimeType: 'image/png', buffer: createTinyPngBuffer() });
        await page.waitForTimeout(1000);
      }

      if (r2State) {
        const hasCreate = r2State.requests.some((r) => r.includes('/api/v1/assets/multipart/create'));
        const hasComplete = r2State.requests.some((r) => r.includes('/api/v1/assets/multipart/complete'));
        const hasPatch = r2State.requests.some((r) => r.startsWith('PATCH /api/v1/files/'));
        if (!hasCreate || !hasComplete || !hasPatch) {
          throw new Error(`R2 upload/unlisted sequence incomplete: ${JSON.stringify(r2State.requests)}`);
        }
      }
      const px = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
      if (px.uniqueBuckets < 4) throw new Error('Canvas blank after custom R2 asset upload');
      return `skyUi=${hasSkyUi}, pbrUi=${hasPbrUi}, r2Reqs=${r2State ? r2State.requests.length : 'live'}`;
    }));

    const passed = results.filter(Boolean).length;
    console.log(`\nSummary: ${passed}/${results.length} scenarios passed | pageErrors=${pageErrors.length} | consoleErrors=${consoleErrors.length}`);
    if (pageErrors.length > 0) console.log('Page errors:', pageErrors.slice(0, 5));
    if (passed !== results.length) process.exitCode = 1;
  } catch (err) {
    console.error(`Runner ERROR: ${err instanceof Error ? err.message : String(err)}`);
    if (server) {
      const logs = server.logs().trim();
      if (logs) console.error(`Server log tail:\n${logs.slice(-800)}`);
    }
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    if (server) server.stop();
  }
}

main();
