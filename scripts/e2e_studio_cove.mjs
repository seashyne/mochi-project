// Opens the example as a new local project. All service calls use the Studio fixture.
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { installProdApiInterceptor } from './e2e_studio_prod_api_mock.mjs';
import { launchBrowser, resolveServerPort, startViteApp, waitForHttp, sampleCanvasPixels } from './e2e_studio_prod_helpers.mjs';

const file = resolve('examples/Lantern-Cove.mochi');
const source = JSON.parse(readFileSync(file, 'utf8'));
const output = resolve('artifacts/studio-26.1.32');
mkdirSync(output, {recursive:true});
const port = await resolveServerPort();
const url = 'http://127.0.0.1:' + port + '/';
const server = startViteApp({config:'vite.studio.config.ts', port, preview:true});
let browser;
try {
  await waitForHttp(url, 45000, server);
  browser = await launchBrowser();
  const context = await browser.newContext({viewport:{width:1600,height:940}});
  await context.addInitScript(() => {
    localStorage.setItem('mochi_lang_pref', 'th');
    localStorage.setItem('mochi_theme','dark');
  });
  const api = await installProdApiInterceptor(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type()==='error') errors.push(message.text()); });
  await page.goto(url);
  const selectFile = page.waitForEvent('filechooser');
  await page.getByTestId('open-mochi-file-btn').click();
  await (await selectFile).setFiles(file);
  const viewport = page.locator('canvas.cursor-crosshair');
  await viewport.waitFor();
  await page.waitForTimeout(1600);
  await page.screenshot({path:output+'/cove-editor.png'});
  await page.getByTestId('studio-topbar-save').click();
  for (let i=0; i<50 && !api.draftSaves.length; i++) await page.waitForTimeout(100);
  const saved = api.draftSaves.at(-1).parsed.objects;
  assert.equal(saved.length, source.objects.length);
  assert.deepEqual(saved.find(o=>o.type==='terrain').terrain,source.objects.find(o=>o.type==='terrain').terrain);
  console.log('Opened and saved',saved.length,'objects, including the cave and lagoon');
  await page.keyboard.press('F5');
  await page.getByLabel('Stop playtest').waitFor();
  await page.locator('canvas.touch-none').first().waitFor();
  await page.waitForTimeout(2300);
  const pixels = await sampleCanvasPixels(page, 'canvas.touch-none');
  assert.ok(pixels.uniqueBuckets > 5);
  await page.screenshot({path:output+'/cove-play.png'});
  // Advance by display frames so software rendering still gets a full movement sequence.
  await page.setViewportSize({width:1024,height:680});
  await page.keyboard.down('w');
  await page.evaluate(async () => {
    for (let i=0; i<75; i++) await new Promise(done => requestAnimationFrame(done));
  });
  await page.keyboard.up('w');
  await page.waitForTimeout(450);
  await page.screenshot({path:output+'/cove-trail.png'});
  console.log('Playtest buckets',pixels.uniqueBuckets);
  await page.keyboard.press('Shift+F5');
  await viewport.waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(api.externalLeaks, []);
} finally {
  await browser?.close();
  await server.stop();
}
