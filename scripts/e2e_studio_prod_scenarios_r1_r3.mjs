// Tier 4 Playwright scenarios R1-R3: Viewport/Lighting/Grid, Part Resize/Properties, Context Menu/Explorer.
// Assertions follow ORIGINAL_REQUEST.md and PROJECT.md contracts (never weakened for baselines).

import { assertNoNativeContextMenu, sampleCanvasPixels } from './e2e_studio_prod_helpers.mjs';

async function readVec3Row(page, label) {
  const row = page.locator('div', { has: page.locator(`> div:text-is("${label}")`) }).filter({
    has: page.locator('[data-testid="scrub-axis-x"]')
  }).first();
  const x = Number(await row.locator('[data-testid="scrub-axis-x"] input[type="number"]').inputValue());
  const y = Number(await row.locator('[data-testid="scrub-axis-y"] input[type="number"]').inputValue());
  const z = Number(await row.locator('[data-testid="scrub-axis-z"] input[type="number"]').inputValue());
  return { x, y, z, row };
}

function approx(a, b, tol = 0.06) {
  return Math.abs(a - b) <= tol;
}

function chromaSum(band) {
  return band.avgR + band.avgG + band.avgB;
}

export async function scenarioR1ViewportLightingGrid(page, studioUrl) {
  await page.goto(studioUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('[data-testid="studio-hub-landing"]').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('[data-testid="use-template-btn-obby"]').click();
  await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('[aria-label="Explorer"] [data-part-id]').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(2000);

  const initial = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
  if (initial.uniqueBuckets < 4) throw new Error(`Canvas blank (buckets=${initial.uniqueBuckets})`);
  if (chromaSum(initial.centerBand) <= 15) throw new Error('Initial viewport blackout in centerBand');
  if (initial.overallWhiteoutRatio > 0.6 || initial.centerBand.whiteoutRatio > 0.6) {
    throw new Error(`Whiteout overexposure (${(initial.overallWhiteoutRatio * 100).toFixed(1)}%)`);
  }
  const u = initial.upperBand;
  if (u.avgB <= u.avgR || u.blueDominantRatio < 0.2) {
    throw new Error(`Single-sun sky blue missing in upperBand (${u.avgR.toFixed(0)},${u.avgG.toFixed(0)},${u.avgB.toFixed(0)})`);
  }

  const gridBtn = page.locator('[data-testid="viewport-grid-toggle"]');
  const pressedBefore = await gridBtn.getAttribute('aria-pressed');
  await gridBtn.click();
  await page.waitForTimeout(350);
  const pressedOff = await gridBtn.getAttribute('aria-pressed');
  const gridOffPx = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
  await gridBtn.click();
  await page.waitForTimeout(350);
  const pressedOn = await gridBtn.getAttribute('aria-pressed');
  if (pressedBefore === pressedOff || pressedOn !== pressedBefore) {
    throw new Error(`Grid toggle aria-pressed stuck: ${pressedBefore} -> ${pressedOff} -> ${pressedOn}`);
  }
  if (gridOffPx.signature === initial.signature) {
    throw new Error('Workspace grid toggle produced zero visual canvas change');
  }

  const box = await page.locator('canvas.cursor-crosshair').first().boundingBox();
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(cx + 120, cy - 45, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  await page.mouse.wheel(0, -320);
  await page.waitForTimeout(300);
  const nearPx = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
  await page.mouse.wheel(0, 650);
  await page.waitForTimeout(350);
  const farPx = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');

  if (nearPx.uniqueBuckets < 4 || farPx.uniqueBuckets < 4) {
    throw new Error(`Canvas blank across zoom: near=${nearPx.uniqueBuckets}, far=${farPx.uniqueBuckets}`);
  }
  if (nearPx.signature === farPx.signature) {
    throw new Error('Zoom near/far produced identical canvas pixels');
  }
  if (chromaSum(nearPx.centerBand) <= 15 || chromaSum(farPx.centerBand) <= 15) {
    throw new Error(`Blackout across zoom: nearChroma=${chromaSum(nearPx.centerBand).toFixed(1)}, farChroma=${chromaSum(farPx.centerBand).toFixed(1)}`);
  }
  if (farPx.centerBand.whiteoutRatio > 0.65) {
    throw new Error(`Far zoom color washout (${(farPx.centerBand.whiteoutRatio * 100).toFixed(1)}%)`);
  }

  await page.locator('[aria-label="Explorer"] [data-part-id]').nth(1).click();
  await page.waitForTimeout(150);
  const beforeFocusPx = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(350);
  const afterFocusPx = await sampleCanvasPixels(page, 'canvas.cursor-crosshair');
  if (afterFocusPx.signature === beforeFocusPx.signature) {
    throw new Error('KeyF focus shortcut did not change viewport framing');
  }

  return `buckets=${initial.uniqueBuckets}, gridToggle=${pressedBefore}->${pressedOff}->${pressedOn}, zoomSig=${nearPx.signature}->${farPx.signature}, focusSig=${beforeFocusPx.signature}->${afterFocusPx.signature}`;
}

export async function scenarioR2PartManipulationAndProperties(page, apiState) {
  const partRows = page.locator('[aria-label="Explorer"] [data-part-id]');
  const beforeCount = await partRows.count();
  await page.locator('[data-testid="studio-rail-insert"]').click();
  await page.locator('button:has-text("Cube Block")').first().click();
  await page.waitForTimeout(250);
  const afterCount = await partRows.count();
  if (afterCount <= beforeCount) throw new Error(`Cube Block insert failed (${beforeCount} -> ${afterCount})`);

  const pos0 = await readVec3Row(page, 'Position');
  const size0 = await readVec3Row(page, 'Size');
  await page.locator('div[title*="Extend only one face"] button:text-is("+X")').first().click();
  await page.waitForTimeout(200);
  const pos1 = await readVec3Row(page, 'Position');
  const size1 = await readVec3Row(page, 'Size');

  if (!approx(size1.x, size0.x + 1) || !approx(size1.y, size0.y) || !approx(size1.z, size0.z)) {
    throw new Error(`1-Side +X resized wrong axes: ${JSON.stringify(size0)} -> ${JSON.stringify(size1)}`);
  }
  if (!approx(pos1.x, pos0.x + 0.5)) {
    throw new Error(`1-Side +X failed to anchor opposite -X face: pos.x ${pos0.x} -> ${pos1.x}`);
  }

  const sizeYInput = size1.row.locator('[data-testid="scrub-axis-y"] input[type="number"]');
  await sizeYInput.click();
  await sizeYInput.fill('3');
  await sizeYInput.press('Enter');
  await page.waitForTimeout(150);
  const size2 = await readVec3Row(page, 'Size');
  if (!approx(size2.y, 3) || !approx(size2.x, size1.x)) {
    throw new Error(`Direct numeric Size.Y edit failed: expected y=3, got ${JSON.stringify(size2)}`);
  }

  const matRow = page.locator('div.flex.items-center.gap-2', {
    has: page.locator('> span:text-is("Material")')
  }).first();
  await matRow.locator('select').first().selectOption('neon');

  await page.locator('select[aria-label="Part PBR Texture"]').selectOption('brick_red');
  const texVal = await page.locator('select[aria-label="Part PBR Texture"]').inputValue();
  if (texVal !== 'brick_red') throw new Error(`PBR texture select failed: ${texVal}`);

  await page.locator('button[title="Open 36-colour BrickColor palette & Hex input"]').first().click();
  await page.locator('input[aria-label="Hex colour code"]').first().fill('#ef4444');
  await page.locator('button[aria-label="Use colour #ef4444"][aria-pressed="true"]').waitFor({ state: 'visible', timeout: 3000 });

  const transRow = page.locator('div.flex.items-center.gap-2', {
    has: page.locator('> span:text-is("Transparency")')
  }).first();
  await transRow.locator('input[type="range"]').first().fill('0.5');
  const transBadge = await transRow.locator('span.tabular-nums').last().innerText();
  if (transBadge.trim() !== '0.50') {
    throw new Error(`Transparency numeric readout did not update to 0.50 (got "${transBadge}")`);
  }

  const quickBar = page.locator('[data-testid="studio-part-quick-bar"]');
  await quickBar.locator('button:has-text("Collide: On")').click();
  await quickBar.locator('button:has-text("Pass-Through")').waitFor({ state: 'visible', timeout: 3000 });
  await quickBar.locator('button:has-text("Visible")').click();
  await quickBar.locator('button:has-text("Hidden")').waitFor({ state: 'visible', timeout: 3000 });
  await page.locator('[aria-label="Explorer"] [aria-selected="true"] [aria-label="Hidden"]').waitFor({ state: 'visible', timeout: 3000 });

  await page.locator('[data-testid="studio-topbar-save"]').click();
  await page.waitForTimeout(450);
  if (apiState && apiState.draftSaves.length > 0) {
    const objs = apiState.draftSaves[apiState.draftSaves.length - 1].parsed?.objects || [];
    const saved = objs.find((o) => o.material === 'neon' && o.materialTexture === 'brick_red');
    if (!saved || saved.canCollide !== false || saved.visible !== false || !approx(saved.transparency ?? 0, 0.5, 0.02)) {
      throw new Error(`Draft save dropped R2 part properties: ${JSON.stringify(saved)}`);
    }
  }

  await page.locator('[data-testid="studio-topbar-play"]').click();
  await page.locator('[aria-label="Stop playtest"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('canvas.touch-none').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(900);
  const playPx = await sampleCanvasPixels(page, 'canvas.touch-none');
  if (playPx.uniqueBuckets < 3) throw new Error(`R2 Playtest canvas blank (buckets=${playPx.uniqueBuckets})`);
  await page.locator('[aria-label="Stop playtest"]').click();
  await page.locator('canvas.cursor-crosshair').waitFor({ state: 'visible', timeout: 15000 });

  return `sizeX ${size0.x}->${size1.x}, sizeY=${size2.y}, tex=brick_red, trans=0.50, passThrough+hidden saved+playtested`;
}

export async function scenarioR3ContextMenuAndExplorer(page) {
  const tree = page.locator('[role="tree"][aria-label="Scene Hierarchy"]');
  await assertNoNativeContextMenu(page, tree, 'Explorer background');
  await page.locator('[role="menu"]').first().waitFor({ state: 'visible', timeout: 4000 });
  await page.keyboard.press('Escape');

  await assertNoNativeContextMenu(page, page.locator('[data-testid="studio-ribbon-tab-home"]').first(), 'Ribbon chrome');
  await assertNoNativeContextMenu(page, page.locator('input[placeholder="Filter"]').first(), 'Properties chrome');

  const partRows = page.locator('[aria-label="Explorer"] [data-part-id]');
  const countBeforeDup = await partRows.count();
  await assertNoNativeContextMenu(page, partRows.first(), 'Explorer part row');
  await page.locator('[role="menu"]').first().waitFor({ state: 'visible', timeout: 4000 });
  const dupItem = page.locator('[role="menu"] [role="menuitem"]:has-text("Duplicate")').first();
  if (!(await dupItem.isVisible().catch(() => false))) {
    await page.keyboard.press('Escape');
    throw new Error('Context menu missing accessible [role="menuitem"] Duplicate action');
  }
  await dupItem.click();
  await page.waitForTimeout(250);
  const countAfterDup = await partRows.count();
  if (countAfterDup <= countBeforeDup) {
    throw new Error(`Context menu Duplicate did not add a part (${countBeforeDup} -> ${countAfterDup})`);
  }

  const canvas = page.locator('canvas.cursor-crosshair').first();
  await assertNoNativeContextMenu(page, canvas, '3D Viewport canvas');
  const canvasMenuVisible = await page.locator('[role="menu"]').first().isVisible().catch(() => false);
  if (canvasMenuVisible) await page.keyboard.press('Escape');
  if (!canvasMenuVisible) {
    throw new Error('Right-click on 3D Viewport suppressed native menu but did not open Studio custom context menu');
  }

  const searchInput = page.locator('[aria-label="Explorer"] input[placeholder="Search"]');
  await searchInput.fill('ServerScriptService');
  await page.waitForTimeout(150);
  const sssVisible = await page.locator('[aria-label="Explorer"] [data-service-id="serverscriptservice"]').isVisible();
  await page.locator('[aria-label="Clear explorer search"]').click();
  if (!sssVisible) throw new Error('Explorer search did not match service name ServerScriptService');

  await page.locator('[data-testid="explorer-open-insert-btn"]').click();
  await page.locator('[data-testid="insert-object-picker"]').waitFor({ state: 'visible', timeout: 4000 });
  await page.locator('[data-testid="insert-object-search"]').fill('Block');
  await page.locator('[data-testid="insert-option-block"]').first().click();
  await page.waitForTimeout(200);

  const count = await partRows.count();
  await partRows.nth(count - 2).click();
  await partRows.nth(count - 1).click({ modifiers: ['Shift'] });
  await partRows.nth(count - 1).click({ button: 'right' });
  await page.locator('[role="menu"]').first().waitFor({ state: 'visible', timeout: 4000 });
  const selectedAfterRightClick = await page.locator('[aria-label="Explorer"] [data-part-id][aria-selected="true"]').count();
  await page.keyboard.press('Escape');
  if (selectedAfterRightClick < 2) {
    throw new Error(`Multi-selection not preserved on right-click (selected=${selectedAfterRightClick})`);
  }

  await page.locator('[aria-label="Explorer"] button:has-text("Group")').click();
  await page.locator('[aria-label="Explorer"] button:has-text("Ungroup")').waitFor({ state: 'visible', timeout: 4000 });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  if (await page.locator('[aria-label="Explorer"] button:has-text("Ungroup")').isVisible().catch(() => false)) {
    throw new Error('Control+Z did not undo Group into Model');
  }

  return 'native menu suppressed across chrome/viewport, menuitem Duplicate + multi-select right-click + search/insert/group/undo verified';
}
