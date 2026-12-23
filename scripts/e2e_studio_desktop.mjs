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
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-${tool}-${width}.png` });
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
  await byId('terrain-generate').click();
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
  await byId('terrain-generate').click();
  await dialog.locator('button').first().click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await layers.inputValue(), layerId);
  assert.deepEqual(terrain(await save()), flat);
  await byId('biome-island').click();
  if (process.argv.includes('--shots')) {
    await page.setViewportSize({ width: 1600, height: 940 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-create.png` });
  }
  await byId('terrain-generate').click();
  await dialog.locator('button').last().click();
  await byId('terrain-edit').click();
  await dialog.waitFor({ state: 'hidden' });
  await byId('brush-sculpt').click();
  const radius = page.locator('.studio-terrain .terrain-range input[type="number"]').first();
  const before = Number(await radius.inputValue());
  await page.keyboard.press(']');
  assert.equal(Number(await radius.inputValue()), before + 1);
  await page.keyboard.press('Escape');
  assert.equal(await byId('brush-toggle').getAttribute('aria-pressed'), 'false');
  const objects = await save();
  assert.notEqual(terrain(objects).heights, flat.heights);
  if (process.argv.includes('--shots')) {
    await page.setViewportSize({ width: 1600, height: 900 });
    await byId('brush-sculpt').click();
    await page.locator('canvas.cursor-crosshair').hover();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-island-1600.png` });
    await page.keyboard.press('Escape');
  }
  const canvas = page.locator('canvas.cursor-crosshair');
  const regionClick = async () => {
    const bounds = await canvas.boundingBox();
    const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
    await page.mouse.move(cx - 42, cy - 12);
    await page.mouse.down();
    await page.mouse.move(cx + 50, cy + 37, { steps: 6 });
    await page.mouse.up();
  };
  await byId('brush-select').click();
  await regionClick();
  const fields = page.locator('.studio-terrain .terrain-row input[type=number]:visible');
  await page.waitForFunction(() => [...document.querySelectorAll('.studio-terrain .terrain-row input[type=number]')]
    .filter(el => el.offsetWidth).some(el => Number(el.value) > 0 && Number(el.value) < 40));
  assert.equal(await fields.count(), 4);
  if (process.argv.includes('--shots')) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-selection.png` });
  }
  assert.equal(terrain(objects).smooth, true);
  await byId('brush-transform').click();
  await byId('voxel-rotate').click();
  const angle = page.locator('.terrain-angles input[type=number]').nth(1);
  await angle.fill('33');
  await angle.press('Enter');
  assert.equal(await angle.inputValue(), '33');
  if (process.argv.includes('--shots')) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-rotate.png` });
  }
  await byId('transform-apply').click();
  await byId('transform-apply').waitFor({ state: 'hidden' });
  assert.notDeepEqual(terrain(await save()), terrain(objects));
  await page.keyboard.press('Control+z');
  assert.deepEqual(terrain(await save()), terrain(objects));
  await byId('brush-sea').click();
  await byId('sea-fill').click();
  assert.ok(terrain(await save()).tides);
  await page.keyboard.press('Control+z');
  assert.deepEqual(terrain(await save()), terrain(objects));
  console.log('Three-axis tools, saved rotation, local sea level and undo passed');
  await byId('brush-fill').click();
  await byId('material-snow').click();
  await byId('region-fill').click();
  const snow = terrain(await save());
  assert.notEqual(snow.materials, terrain(objects).materials);
  await page.keyboard.press('Control+z');
  assert.equal(terrain(await save()).materials, terrain(objects).materials);
  await byId('brush-select').click();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  assert.equal(await byId('brush-transform').getAttribute('aria-pressed'), 'true');
  const sizeOfRegion = async () => (await fields.evaluateAll(nodes => nodes.map(n => Number(n.value)))).slice(2);
  const originalSize = await sizeOfRegion();
  await regionClick();
  assert.deepEqual(await sizeOfRegion(), originalSize, 'translating a pasted selection must preserve dimensions');
  await page.keyboard.press('Escape');
  assert.equal(await byId('brush-select').getAttribute('aria-pressed'), 'true');
  await byId('brush-draw').click();
  await byId('shape-box').click();
  await canvas.click();
  assert.notEqual(terrain(await save()).heights, terrain(objects).heights);
  await page.keyboard.press('Control+z');
  await byId('terrain-create').click();
  assert.ok(await byId('terrain-within').isChecked());
  await byId('biome-mix').selectOption('mountains');
  await byId('terrain-generate').click();
  await dialog.locator('canvas').waitFor();
  if (process.argv.includes('--shots')) {
    await page.screenshot({ path: `artifacts/studio-26.1.31/${theme}-preview.png` });
  }
  await dialog.locator('button').last().click();
  await dialog.waitFor({ state: 'hidden' });
  const mixed = terrain(await save());
  assert.notEqual(mixed.heights, terrain(objects).heights);
  assert.equal(mixed.width, terrain(objects).width);
  await page.keyboard.press('Control+z');
  assert.deepEqual(terrain(await save()), terrain(objects));
  await byId('terrain-within').uncheck();
  await byId('heightmap-tab').click();
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,8,8);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('.terrain-file input').first().setInputFiles({
    name: 'height.png', mimeType: 'image/png', buffer: Buffer.from(image,'base64')
  });
  await byId('terrain-generate').click();
  await dialog.locator('button').last().click();
  await page.locator('.studio-terrain fieldset:enabled').waitFor();
  assert.equal(terrain(await save()).heights, '12*1600');
  await byId('clear-layer').click();
  await dialog.locator('button').last().click();
  assert.equal(terrain(await save()).heights, '0*1600');
  await page.keyboard.press('Control+z');
  assert.equal(terrain(await save()).heights, '12*1600');
  await page.keyboard.press('Control+z');
  assert.deepEqual(terrain(await save()), terrain(objects));
  console.log('Region drag, fill, clipboard, draw, raster import, clear and undo passed');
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
