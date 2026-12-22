// Usage: node scripts/e2e_studio_desktop.mjs [--preview] [--shots] [--light]
// Isolated browser profile. All service calls use the existing local Studio fixture.
import assert from 'node:assert/strict';
import { installProdApiInterceptor } from './e2e_studio_prod_api_mock.mjs';
import { launchBrowser, resolveServerPort, startViteApp, waitForHttp } from './e2e_studio_prod_helpers.mjs';

const port = await resolveServerPort();
const url = 'http://127.0.0.1:' + port + '/';
const preview = process.argv.includes('--preview');
const theme = process.argv.includes('--light') ? 'light' : 'dark';
const server = startViteApp({ config: 'vite.studio.config.ts', port, preview });
let browser;

async function checkViewport(page, width, height, tool) {
  await page.setViewportSize({ width, height });
  await page.getByTestId('studio-rail-' + tool).click();
  const panel = page.locator('[data-pane-id="pane_toolbox"]');
  await panel.locator('.studio-terrain,.studio-library').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas.cursor-crosshair');
    return canvas.clientHeight > 200 && canvas.clientWidth > 350;
  });
  const [transform, camera] = await page.locator('.studio-view-tools [role="toolbar"]')
    .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  assert.ok(transform.right <= camera.left || transform.bottom <= camera.top, 'Overlapping viewport controls');
  const overflow = await panel.evaluate(root => Array.from(root.querySelectorAll(
    '.studio-library-header,.studio-library-filters > div,.studio-model-actions,.studio-brush-grid'
  )).filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
  assert.deepEqual(overflow, [], 'Controls clipped by dock');
  const size = await page.locator('canvas.cursor-crosshair').boundingBox();
  const row = await page.locator('[aria-label="Explorer"] [data-part-id]').first().boundingBox();
  const tree = await page.locator('[aria-label="Explorer"]').boundingBox();
  assert.ok(row.y + row.height <= tree.y + tree.height + 1, 'Explorer first item must be visible');
  if (process.argv.includes('--shots')) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `artifacts/studio-26.1.29/${theme}-${tool}-${width}.png` });
  }
  console.log(theme, width, tool, 'viewport', Math.round(size.width), Math.round(size.height));
}

async function checkDock(page) {
  const pane = page.locator('[data-pane-id="pane_viewport"]');
  const canvas = await page.locator('canvas.cursor-crosshair').elementHandle();
  await pane.getByLabel('Maximize pane').click();
  assert.ok((await canvas.boundingBox()).width > 880);
  await pane.getByLabel('Restore pane').click();
  assert.ok(await canvas.evaluate(node => node.isConnected), 'Restoring must preserve the same canvas');
  await page.getByTestId('studio-ribbon-part').click();
  const item = page.getByTestId('studio-part-options').locator('button').last();
  await item.click({ trial: true });
  await page.keyboard.press('Escape');
  await page.getByTestId('studio-part-options').waitFor({ state: 'hidden' });
  console.log('Dock and part menu passed');
}

async function checkLibrary(page) {
  const byId = id => page.getByTestId('studio-' + id);
  await byId('rail-models').click();
  const house = byId('model-card-kit:timber_house');
  const filters = byId('models-panel').locator('.studio-library-filters');
  await house.locator('.studio-library-star').click();
  await filters.locator('[aria-pressed]').click();
  assert.equal(await byId('models-panel').locator('.studio-library-item').count(), 1);
  await filters.locator('button').last().click();
  await byId('models-search').fill('no match here');
  await byId('models-panel').locator('button.underline').click();
  await byId('rail-materials').click();
  await byId('rail-models').click();
  assert.equal(await house.locator('.studio-library-star').getAttribute('aria-pressed'), 'true');
  assert.equal(await byId('models-panel').locator('[data-list]').getAttribute('data-list'), 'true');
  const stamp = byId('model-stamp-timber_house');
  await stamp.click();
  await page.keyboard.press('r');
  const canvas = page.locator('canvas.cursor-crosshair');
  await canvas.click({ position: { x: 180, y: 168 } });
  const houseRow = page.locator('[aria-label="Explorer"] [data-part-id]').filter({ hasText: 'Timber_House' }).first();
  await houseRow.waitFor();
  assert.equal(await stamp.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await stamp.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Control+z');
  await houseRow.waitFor({ state: 'detached' });
  const rows = page.locator('[aria-label="Explorer"] [data-part-id]');
  const count = await rows.count();
  await byId('model-add-kit:timber_house').click();
  await rows.filter({ hasText: 'Timber_House' }).first().waitFor();
  await page.keyboard.press('Control+z');
  await rows.filter({ hasText: 'Timber_House' }).first().waitFor({ state: 'detached' });
  assert.equal(await rows.count(), count);
  await rows.first().click();
  await byId('rail-materials').click();
  await byId('materials-search').fill('red brick');
  await byId('material-brick_red').click();
  assert.equal(await page.getByLabel('Part PBR Texture', { exact: true }).inputValue(), 'brick_red');
  console.log('Favorites, filters, stamp, undo and material sync passed');
}

async function checkTerrain(page, api) {
  const byId = id => page.getByTestId('studio-' + id);
  await byId('rail-terrain').click();
  await byId('biome-flat').click();
  const layers = page.locator('.studio-terrain select.studio-catalog-group');
  await layers.waitFor();
  const layerId = await layers.inputValue();
  const save = async () => {
    const count = api.draftSaves.length;
    await byId('topbar-save').click();
    for (let i = 0; i < 50 && api.draftSaves.length === count; i++) await page.waitForTimeout(100);
    assert.ok(api.draftSaves.length > count);
    return api.draftSaves.at(-1).parsed.objects;
  };
  const terrain = objects => objects.find(o => o.id === layerId).terrain;
  const flat = terrain(await save());
  const dialog = page.locator('dialog[open]');
  await byId('biome-island').click();
  await dialog.locator('button').first().click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await layers.inputValue(), layerId);
  assert.deepEqual(terrain(await save()), flat);
  await byId('biome-island').click();
  await dialog.locator('button').last().click();
  await dialog.waitFor({ state: 'hidden' });
  await byId('brush-raise').click();
  const radius = page.locator('.studio-terrain input[type="number"]').first();
  const before = Number(await radius.inputValue());
  await page.keyboard.press(']');
  assert.equal(Number(await radius.inputValue()), before + 1);
  await page.keyboard.press('Escape');
  assert.equal(await byId('brush-toggle').getAttribute('aria-pressed'), 'false');
  const objects = await save();
  assert.notEqual(terrain(objects).heights, flat.heights);
  if (process.argv.includes('--shots')) {
    await page.setViewportSize({ width: 1600, height: 900 });
    await byId('brush-raise').click();
    await page.locator('canvas.cursor-crosshair').hover();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `artifacts/studio-26.1.29/${theme}-island-1600.png` });
    await page.keyboard.press('Escape');
  }
  assert.ok(objects.some(o => o.materialTexture === 'brick_red'));
  assert.equal(objects.filter(o => o.type === 'terrain').length, 1);
  assert.ok(objects.find(o => o.id === layerId)?.terrain?.heights);
  await page.keyboard.press('F5');
  await page.getByLabel('Stop playtest').waitFor();
  await page.locator('canvas.touch-none').first().waitFor();
  await page.keyboard.press('Shift+F5');
  await page.locator('canvas.cursor-crosshair').waitFor();
  console.log('Terrain, draft and playtest shortcuts passed');
}

try {
  await waitForHttp(url, 45000, server);
  browser = await launchBrowser();
  const context = await browser.newContext({ colorScheme: theme, viewport: { width: 1366, height: 768 } });
  await context.addInitScript(value => {
    localStorage.setItem('mochi_lang_pref', value === 'dark' ? 'th' : 'en');
    localStorage.setItem('mochi_theme', value);
  }, theme);
  const api = await installProdApiInterceptor(context);
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(url);
  await page.getByTestId('use-template-btn-flat_terrain').click();
  await page.locator('canvas.cursor-crosshair').waitFor();
  await checkViewport(page, 1366, 768, 'models');
  await checkViewport(page, 1920, 947, 'materials');
  await checkViewport(page, 1024, 680, 'terrain');
  await checkDock(page);
  await checkLibrary(page);
  await checkTerrain(page, api);
  assert.deepEqual(api.externalLeaks, []);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.stop();
}
