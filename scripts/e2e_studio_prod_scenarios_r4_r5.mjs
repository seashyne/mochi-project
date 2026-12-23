// Tier 4 Playwright scenarios R4-R5: Experience Settings, Dedicated Publish Page,
// Separate Versioning, Lua Scripting, Playtest, and Published Player Runtime.

import assert from 'node:assert/strict';
import { sampleCanvasPixels, setCodeMirrorContent } from './e2e_studio_prod_helpers.mjs';

async function leavePublishView(page, publishSurface) {
  const backBtn = publishSurface.locator('[data-testid="studio-publish-back"]');
  if (await backBtn.isVisible().catch(() => false)) await backBtn.click();
  else await page.locator('[data-testid="studio-ribbon-tab-home"]').click();
  await page.waitForTimeout(250);
}

// Exercise the real tool controls. A small, non-square corner keeps the rest of the
// ocean at the inherited water level and exposes width/depth transposition errors.
async function configureTerrain(page) {
  const tool = name => page.getByTestId('studio-' + name);
  await tool('terrain-edit').click();
  const surface = page.locator('details').filter({ has: tool('ground-texture') });
  await surface.locator('summary').click();
  await surface.locator('input[type=color]').first().fill('#47895d');
  await tool('ground-texture').selectOption('moss_forest');
  await surface.locator('summary').click();
  await tool('brush-sculpt').click();
  const swatch = tool('material-grass').locator('span');
  assert.equal(await swatch.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(71, 137, 93)');
  await tool('brush-select').click();
  const fields = page.locator('.studio-terrain .terrain-row input[type=number]:visible');
  for (const [idx, value] of [[2, '5'], [3, '3']]) {
    await fields.nth(idx).fill(value);
    await fields.nth(idx).press('Enter');
  }
  await tool('brush-sea').click();
  const level = page.locator('.studio-terrain .terrain-range input[type=number]:visible').first();
  await level.fill('4.5');
  await level.press('Enter');
  await tool('sea-fill').click();
  await page.keyboard.press('Escape');
}

function checkTerrain(terrain) {
  assert.ok(terrain?.heights && terrain?.materials && terrain?.waterLevel > 0, 'Missing island in draft');
  assert.equal(terrain.smooth, true);
  assert.ok(terrain.cuts?.split(',').some(run => !run.startsWith('0*')), 'Missing cave cells');
  assert.equal(terrain.palette?.[0], '#47895d');
  assert.equal(terrain.textures?.[0], 'moss_forest');
  const tides = terrain.tides?.split(',').flatMap(run => {
    const [level, count] = run.split('*').map(Number);
    return Array(count).fill(level);
  });
  const expected = Array.from({length: terrain.width * terrain.depth}, (_, i) =>
    i % terrain.width < 5 && Math.floor(i / terrain.width) < 3 ? 46 : 0);
  assert.deepEqual(tides, expected, 'Local water escaped the 5 x 3 selection');
}

export async function scenarioR4SettingsPublishAndVersioning(page, context, apiState) {
  const failures = [];
  await page.locator('[data-testid="studio-ribbon-game-settings"]').click();
  await page.locator('[data-testid="experience-settings-modal"]').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('[data-testid="exp-settings-tab-world"]').click();
  await page.locator('[data-testid^="exp-physics-preset-"]').nth(1).click();
  await page.locator('[data-testid="exp-settings-save-btn"]').click();
  await page.locator('[data-testid="experience-settings-modal"]').waitFor({ state: 'hidden', timeout: 5000 });

  // Follow the same terrain data from the editor through reload, publish and the player.
  await page.getByTestId('studio-ribbon-tab-terrain').click();
  await page.getByTestId('studio-terrain-create').click();
  await page.getByTestId('studio-biome-island').click();
  if (apiState) await page.getByTestId('studio-biome-caves').check();
  await page.getByTestId('studio-terrain-generate').click();
  const layerId = await page.locator('.studio-terrain select.studio-catalog-group').inputValue();
  if (apiState) await configureTerrain(page);
  await page.getByTestId('studio-ribbon-tab-home').click();

  const savesBefore = apiState ? apiState.draftSaves.length : 0;
  await page.locator('[data-testid="studio-topbar-save"]').click();
  await page.waitForTimeout(500);
  const savesAfterFirst = apiState ? apiState.draftSaves.length : 1;
  const terrain = apiState?.draftSaves.at(-1)?.parsed.objects.find(o => o.id === layerId)?.terrain;
  if (apiState) checkTerrain(terrain);
  const saveV1 = apiState?.draftSaves[savesAfterFirst - 1]?.saveVersion ?? 0;

  if (apiState) {
    if (savesAfterFirst <= savesBefore) failures.push('Draft save did not hit POST /api/v1/games/drafts');
    else {
      const last = apiState.draftSaves[savesAfterFirst - 1];
      if (!last.parsed?.experienceSettings && !last.body?.experienceSettings) {
        failures.push('Saved draft payload omitted experienceSettings');
      }
    }
    if (apiState.gameVersions.size !== 0) {
      failures.push(`Draft save leaked into published gameVersions (${apiState.gameVersions.size})`);
    }
  }

  // Reload the Studio draft URL to verify Experience Settings persistence end-to-end.
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(600);
  await page.locator('[data-testid="studio-ribbon-game-settings"]').click();
  await page.locator('[data-testid="experience-settings-modal"]').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('[data-testid="exp-settings-tab-world"]').click();
  const presetPressed = await page.locator('[data-testid^="exp-physics-preset-"]').nth(1).getAttribute('aria-pressed');
  if (presetPressed !== 'true') {
    failures.push(`ExperienceSettings did not persist across draft reload (preset aria-pressed=${presetPressed})`);
  }
  await page.locator('[data-testid="experience-settings-modal"] button[aria-label="Close"]').click();
  await page.locator('[data-testid="experience-settings-modal"]').waitFor({ state: 'hidden', timeout: 5000 });

  // First publish (v1.0.0) on dedicated inline Publish page.
  const popupPromise1 = context.waitForEvent('page', { timeout: 3000 }).catch(() => null);
  await page.locator('[data-testid="studio-ribbon-tab-publish"]').click();
  const publishPage = page.locator('[data-testid="studio-publish-page"]');
  const fallbackModal = page.locator('[data-testid="studio-publish-modal"]');
  await page.locator('[data-testid="studio-publish-page"], [data-testid="studio-publish-modal"]').first().waitFor({ state: 'visible', timeout: 5000 });
  const isInlinePage = (await publishPage.count()) > 0;
  const surface = isInlinePage ? publishPage.first() : fallbackModal.first();
  if (isInlinePage) {
    const role = await surface.getAttribute('role');
    const cls = (await surface.getAttribute('class')) || '';
    if (role === 'dialog' || cls.includes('fixed inset-0')) {
      failures.push('Publish page still uses modal dialog/fixed inset-0 overlay');
    }
  } else {
    failures.push('Publish rendered as modal overlay instead of dedicated inline Publish page ([data-testid="studio-publish-page"])');
  }

  const verInput = surface.locator('input[type="text"]').nth(2);
  const gameVer1 = (await verInput.inputValue()).trim();
  if (!/^\d+\.\d+\.\d+$/.test(gameVer1) || gameVer1 === String(saveV1)) {
    failures.push(`gameVersion (${gameVer1}) must be semver distinct from saveVersion (${saveV1})`);
  }

  await surface.locator('input[required]').fill('E2E Prod World');
  await surface.locator('button[type="submit"]').click();
  await page.waitForTimeout(700);
  const popup1 = await popupPromise1;
  if (popup1) await popup1.close().catch(() => {});

  if (apiState && (apiState.games.size !== 1 || apiState.gameVersions.size !== 1)) {
    failures.push(`First publish expected 1 game + 1 version (got games=${apiState.games.size}, vers=${apiState.gameVersions.size})`);
  }

  await leavePublishView(page, surface);

  // Draft save after publish bumps saveVersion without touching published gameVersions.
  await page.locator('[data-testid="studio-topbar-save"]').click();
  await page.waitForTimeout(500);
  const saveV2 = apiState?.draftSaves[apiState.draftSaves.length - 1]?.saveVersion ?? 0;
  if (apiState) {
    const saved = apiState.draftSaves.at(-1).parsed.objects.find(o => o.id === layerId);
    assert.deepEqual(saved?.terrain, terrain, 'Terrain changed after reloading the draft');
    if (saveV2 <= saveV1) failures.push(`Draft save after publish did not increment saveVersion (${saveV1} -> ${saveV2})`);
    if (apiState.gameVersions.size !== 1) failures.push(`Draft save altered gameVersions count (${apiState.gameVersions.size})`);
  }

  // Second publish (v1.0.1) must reuse the same gameId (games.size === 1, gameVersions.size === 2).
  const popupPromise2 = context.waitForEvent('page', { timeout: 3000 }).catch(() => null);
  await page.locator('[data-testid="studio-ribbon-tab-publish"]').click();
  await surface.waitFor({ state: 'visible', timeout: 5000 });
  await surface.locator('button:has-text("+patch")').first().click();
  const gameVer2 = (await verInput.inputValue()).trim();
  await surface.locator('button[type="submit"]').click();
  await page.waitForTimeout(700);
  const popup2 = await popupPromise2;
  if (popup2) await popup2.close().catch(() => {});

  if (apiState) {
    if (apiState.games.size !== 1) {
      failures.push(`Second publish created duplicate game record (games=${apiState.games.size}, expected 1)`);
    }
    if (apiState.gameVersions.size !== 2) {
      failures.push(`Second publish did not create 2nd game_versions row (versions=${apiState.gameVersions.size})`);
    }
  }
  await leavePublishView(page, surface);

  if (failures.length > 0) throw new Error(failures.join(' | '));
  return `saveV=${saveV1}->${saveV2}, gameV=${gameVer1}->${gameVer2}, games=1, versions=2, inlinePublishPage=true`;
}

export async function scenarioR5ScriptingPlaytestAndPlayerRuntime(page, context, playerBaseUrl, apiState, ensurePlayerReady) {
  await page.locator('[data-testid="studio-ribbon-tab-script"]').click();
  await page.waitForTimeout(300);
  const plusScript = page.locator('button[title="Create new Server Script in ServerScriptService"]').first();
  if (!(await plusScript.isVisible().catch(() => false))) {
    throw new Error('Create Server Script in ServerScriptService button missing');
  }
  await plusScript.click();

  const luaSource = [
    'local part = Instance.new("Part")',
    'part.Name = "E2E_Script_Part"',
    'part.Position = Vector3.new(0, 4, 0)',
    'part.Color = Color3.fromRGB(239, 68, 68)',
    'local found = Workspace:FindFirstChild("E2E_Script_Part")',
    'print("E2E_LUA_OK:" .. tostring(found ~= nil))'
  ].join('\n');
  await setCodeMirrorContent(page, luaSource);
  await page.locator('button[title="Run & Test Script"]').click();
  await page.locator('text=E2E_LUA_OK:true').first().waitFor({ state: 'visible', timeout: 8000 });

  // Publish release containing the new ServerScriptService script (v1.0.2).
  const popupPromise = context.waitForEvent('page', { timeout: 3000 }).catch(() => null);
  await page.locator('[data-testid="studio-ribbon-tab-publish"]').click();
  const surface = page.locator('[data-testid="studio-publish-page"], [data-testid="studio-publish-modal"]').first();
  await surface.waitFor({ state: 'visible', timeout: 5000 });
  const patchBtn = surface.locator('button:has-text("+patch")').first();
  if (await patchBtn.isVisible().catch(() => false)) await patchBtn.click();
  await surface.locator('button[type="submit"]').click();
  await page.waitForTimeout(700);
  const popup = await popupPromise;
  if (popup) await popup.close().catch(() => {});
  await leavePublishView(page, surface);

  // Verify Playtest executes the script and renders WebGL scene.
  await page.locator('[data-testid="studio-topbar-play"]').click();
  await page.locator('[aria-label="Stop playtest"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('canvas.touch-none').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('text=[play] E2E_LUA_OK:true').first().waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(1400);
  const playPx = await sampleCanvasPixels(page, 'canvas.touch-none');
  if (playPx.uniqueBuckets < 3) throw new Error(`Playtest canvas blank (buckets=${playPx.uniqueBuckets})`);
  await page.locator('[aria-label="Stop playtest"]').click();
  await page.locator('[aria-label="Stop playtest"]').waitFor({ state: 'hidden', timeout: 10000 });
  const back3d = page.locator('button:has-text("3D Viewport")').first();
  if (await back3d.isVisible().catch(() => false)) await back3d.click();
  await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 15000 });

  const publishedGame = apiState ? [...apiState.games.values()].at(-1) : null;
  if (!publishedGame) throw new Error('No published game in apiState to verify Player Runtime /play/:id');
  const latestVer = apiState.gameVersions.get(publishedGame.currentVersionId);
  if (!latestVer || !String(latestVer.manifestJson).includes('E2E_Script_Part')) {
    throw new Error('Latest published manifest does not contain the R5 script');
  }

  const published = JSON.parse(latestVer.manifestJson).objects.find(o => o.type === 'terrain');
  const draft = apiState.draftSaves.at(-1).parsed.objects.find(o => o.id === published?.id);
  assert.ok(draft?.terrain, 'Published map is missing the terrain layer');
  assert.deepEqual(published.terrain, draft.terrain, 'Publishing changed the terrain grid');

  if (ensurePlayerReady) await ensurePlayerReady();
  const playerPage = await context.newPage();
  checkTerrain(published.terrain);
  const runtimeErrors = [];
  const textureMaps = new Set();
  playerPage.on('response', response => {
    const match = /\/materials\/moss_forest\/(color|roughness|normal)\.jpg$/.exec(response.url());
    if (match && response.ok()) textureMaps.add(match[1]);
  });
  playerPage.on('pageerror', (err) => runtimeErrors.push(err.message));
  try {
    await playerPage.goto(`${playerBaseUrl}play/${publishedGame.id}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await playerPage.locator('canvas.cursor-grab').first().waitFor({ state: 'visible', timeout: 30000 });
    await playerPage.waitForTimeout(2200);
    const runtimePx = await sampleCanvasPixels(playerPage, 'canvas.cursor-grab');
    if (runtimePx.uniqueBuckets < 4) throw new Error(`Player Runtime canvas blank (buckets=${runtimePx.uniqueBuckets})`);
    if (runtimePx.overallWhiteoutRatio > 0.65) {
      throw new Error(`Player Runtime whiteout (${(runtimePx.overallWhiteoutRatio * 100).toFixed(1)}%)`);
    }
    const fetchedGame = apiState.requests.some((r) => r === `GET /api/v1/games/${publishedGame.id}`);
    if (!fetchedGame) throw new Error(`Player Runtime did not fetch GET /api/v1/games/${publishedGame.id}`);
    assert.deepEqual([...textureMaps].sort(), ['color', 'normal', 'roughness'], 'Missing terrain PBR maps in Player');
    if (runtimeErrors.length > 0) throw new Error(`Player Runtime pageerror: ${runtimeErrors.join('; ')}`);
    return `scriptOutput=E2E_LUA_OK:true, caves+palette+water+PBR=OK, terrain=${published.terrain.width}x${published.terrain.depth}, published=${latestVer.versionNumber}, playtestBuckets=${playPx.uniqueBuckets}, playerBuckets=${runtimePx.uniqueBuckets}`;
  } finally {
    await playerPage.close();
  }
}
