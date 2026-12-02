// Tier 4 Playwright headless Chromium E2E orchestrator for Mochi Studio + Player Runtime.
// Usage: node scripts/e2e_studio_prod_browser.mjs [--preview] [--gpu] [--studio-port N] [--player-port N]

import { installProdApiInterceptor } from './e2e_studio_prod_api_mock.mjs';
import {
  launchBrowser,
  resolveServerPort,
  startViteApp,
  waitForHttp
} from './e2e_studio_prod_helpers.mjs';
import {
  scenarioR1ViewportLightingGrid,
  scenarioR2PartManipulationAndProperties,
  scenarioR3ContextMenuAndExplorer
} from './e2e_studio_prod_scenarios_r1_r3.mjs';
import {
  scenarioR4SettingsPublishAndVersioning,
  scenarioR5ScriptingPlaytestAndPlayerRuntime
} from './e2e_studio_prod_scenarios_r4_r5.mjs';

function parseArgs(argv) {
  const opts = {
    preview: false,
    gpu: false,
    studioPort: null,
    playerPort: null,
    liveStudioUrl: null,
    livePlayerUrl: null
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preview') opts.preview = true;
    else if (a === '--gpu') opts.gpu = true;
    else if (a === '--studio-port' && argv[i + 1]) opts.studioPort = Number(argv[++i]);
    else if (a === '--player-port' && argv[i + 1]) opts.playerPort = Number(argv[++i]);
    else if (a === '--live-studio-url' && argv[i + 1]) opts.liveStudioUrl = argv[++i];
    else if (a === '--live-player-url' && argv[i + 1]) opts.livePlayerUrl = argv[++i];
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

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const studioPort = opts.liveStudioUrl ? null : await resolveServerPort(opts.studioPort);
  const playerPort = opts.livePlayerUrl ? null : await resolveServerPort(opts.playerPort);
  const studioUrl = opts.liveStudioUrl || `http://127.0.0.1:${studioPort}/`;
  const playerUrl = opts.livePlayerUrl || `http://127.0.0.1:${playerPort}/`;

  const studioServer = opts.liveStudioUrl
    ? null
    : startViteApp({
        config: 'vite.studio.config.ts',
        port: studioPort,
        preview: opts.preview,
        env: { VITE_PLAYER_URL: playerUrl.replace(/\/$/, '') }
      });
  let playerServer = null;
  let browser = null;
  let cleaning = false;

  const cleanup = async () => {
    if (cleaning) return;
    cleaning = true;
    await Promise.all([
      browser ? browser.close().catch(() => {}) : Promise.resolve(),
      studioServer ? studioServer.stop().catch(() => {}) : Promise.resolve(),
      playerServer ? playerServer.stop().catch(() => {}) : Promise.resolve()
    ]);
  };

  const onSignal = (sig) => {
    console.error(`\nReceived ${sig}, cleaning up browser and Vite servers...`);
    void cleanup().finally(() => process.exit(130));
  };
  process.once('SIGINT', () => onSignal('SIGINT'));
  process.once('SIGTERM', () => onSignal('SIGTERM'));

  const ensurePlayerReady = async () => {
    if (opts.livePlayerUrl) return;
    if (!playerServer) {
      playerServer = startViteApp({ config: 'vite.player.config.ts', port: playerPort, preview: opts.preview });
    }
    await waitForHttp(playerUrl, 45000, playerServer);
  };

  const pageErrors = [];
  const consoleErrors = [];

  try {
    if (studioServer) await waitForHttp(studioUrl, 45000, studioServer);

    browser = await launchBrowser({ useGpu: opts.gpu });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const apiState = (opts.liveStudioUrl && opts.livePlayerUrl)
      ? null
      : await installProdApiInterceptor(context);

    const page = await context.newPage();
    const http404s = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    context.on('response', (res) => {
      if (res.status() >= 400) http404s.push(`${res.status()} ${res.url()}`);
    });

    console.log(`Studio: ${studioUrl} | Player: ${playerUrl} (${opts.preview ? 'preview' : 'dev'}, ${opts.gpu ? 'gpu' : 'swiftshader'})`);

    const results = [];
    results.push(await runScenario('R1 Viewport, Lighting & Grid', () => scenarioR1ViewportLightingGrid(page, studioUrl)));
    results.push(await runScenario('R2 Part Resize & Properties', () => scenarioR2PartManipulationAndProperties(page, apiState)));
    results.push(await runScenario('R3 Context Menu & Explorer', () => scenarioR3ContextMenuAndExplorer(page)));
    results.push(await runScenario('R4 Settings, Publish & Versions', () => scenarioR4SettingsPublishAndVersioning(page, context, apiState)));
    results.push(await runScenario('R5 Scripting, Playtest & Player', () => scenarioR5ScriptingPlaytestAndPlayerRuntime(page, context, playerUrl, apiState, ensurePlayerReady)));

    const passed = results.filter(Boolean).length;
    const leaks = apiState?.externalLeaks ?? [];
    console.log(`\nSummary: ${passed}/${results.length} scenarios passed | pageErrors=${pageErrors.length} | consoleErrors=${consoleErrors.length} | externalLeaks=${leaks.length}`);
    if (pageErrors.length > 0) console.log('Page errors:', pageErrors.slice(0, 5));
    if (consoleErrors.length > 0) console.log('Console errors:', consoleErrors.slice(0, 10));
    if (http404s.length > 0) console.log('HTTP >=400 responses:', http404s.slice(0, 10));
    if (leaks.length > 0) console.log('External network leaks:', leaks.slice(0, 10));
    if (passed !== results.length || pageErrors.length > 0 || leaks.length > 0) process.exitCode = 1;
  } catch (err) {
    console.error(`Runner ERROR: ${err instanceof Error ? err.message : String(err)}`);
    if (studioServer) {
      const logs = studioServer.logs().trim();
      if (logs) console.error(`Studio log tail:\n${logs.slice(-600)}`);
    }
    if (playerServer) {
      const logs = playerServer.logs().trim();
      if (logs) console.error(`Player log tail:\n${logs.slice(-600)}`);
    }
    process.exitCode = 1;
  } finally {
    await cleanup();
  }
}

main();
