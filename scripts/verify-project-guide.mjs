// Verify the offline project guide in Chrome. Run from the repository root.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { findChrome } from './e2e_studio_prod_helpers.mjs';

const root = resolve(import.meta.dirname, '..');
const read = file => readFileSync(resolve(root, file), 'utf8');
const workspace = JSON.parse(read('Mochi.code-workspace'));
const { scripts } = JSON.parse(read('package.json'));
const files = new Set();

function checkCommand(command) {
  const [, name] = command.match(/^npm (?:run )?([\w:-]+)/) ?? [];
  if (name) assert.ok(scripts[name], 'Missing npm script ' + name);
  if (command.startsWith('node ')) checkPath(command.split(' ')[1]);
}

function checkPath(path) {
  const file = resolve(root, path);
  assert.ok(!relative(root, file).startsWith('..') && existsSync(file), 'Invalid path ' + path);
}

for (const folder of workspace.folders) checkPath(folder.path);
for (const task of workspace.tasks.tasks) {
  checkCommand(task.command);
  assert.equal(task.options.cwd, '${workspaceFolder:Mochi}');
}
assert.ok(workspace.folders.some(folder => folder.name === 'Mochi' && folder.path === '.'));
for (const doc of ['mochi/src/design-system/studio/README.md', 'mochi/src/engine/terrain/README.md']) {
  for (const [, link] of read(doc).matchAll(/\]\(([^)]+)\)/g)) checkPath(resolve(root, doc, '..', link));
}

const browser = await chromium.launch({ executablePath: findChrome(), args: ['--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) errors.push('External request ' + request.url());
  });
  await page.goto(pathToFileURL(resolve(root, 'docs/START_HERE.html')).href);
  const visiblePaths = page.locator('#paths a');
  const search = page.getByRole('searchbox');
  const expand = page.locator('#expand');
  for (const link of await page.locator('a[href],script[src],img[src],link[href]').evaluateAll(
    elements => elements.map(el => el.href || el.src)
  )) checkPath(fileURLToPath(link));

  const groups = await page.locator('[data-group]').all();
  assert.equal(groups.length, 8);
  for (const button of groups) {
    await button.click();
    if (await expand.isVisible()) await expand.click();
    assert.ok(await visiblePaths.count());
    for (const file of await visiblePaths.all()) {
      const path = await file.locator('code').innerText();
      checkPath(path);
      assert.equal(await file.getAttribute('href'), '../' + path);
      files.add(path);
    }
  }
  for (const button of await page.locator('#stages button').all()) {
    await button.click();
    const commands = await page.locator('#commands code').allTextContents();
    assert.ok(commands.length);
    commands.forEach(checkCommand);
  }

  await page.keyboard.press('/');
  assert.ok(await search.evaluate(input => document.activeElement === input));
  await search.fill('ขุดถ้ำ');
  assert.ok((await visiblePaths.allInnerTexts()).some(text => text.includes('brushes/volume.ts')));
  await search.fill('missing-file-name');
  assert.equal(await visiblePaths.count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '');
  for (const width of [1440, 1024, 841, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    for (const button of await page.locator('[data-term]').all()) {
      await button.click();
      assert.ok(await visiblePaths.count());
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, 'Guide overflows at width ' + width);
      await page.locator('#reset').click();
    }
  }
  await page.locator('[data-group=terrain]').click();
  await page.locator('#paths li button').first().click();
  await page.locator('#status:not(:empty)').waitFor();
  assert.deepEqual(errors, []);
  console.log('Guide passed with ' + files.size + ' source links, ' + groups.length + ' groups and 6 viewport widths.');
} finally {
  await browser.close();
}
