#!/usr/bin/env node
// Single-command release version bumper for Mochi / Tonnam Beta.
// Usage:
//   node scripts/bump-version.mjs --semver 0.2.4 --web 26.2.4 [--studio 26.1.3-creator] [--native]
// Without --native, desktop client CalVer entries (studio/mobile) keep their built artifact versions
// unless explicitly passed via --studio / --mobile.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArg(args, flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : null;
}

export function bumpPackageJson(text, semver) {
  return text.replace(/"version"\s*:\s*"[^"]+"/, `"version": "${semver}"`);
}

export function bumpCloudVersionTs(text, { semver, web, studio, mobile }) {
  let out = text;
  out = out.replace(/CLOUD_PLATFORM_VERSION = '[^']+'/, `CLOUD_PLATFORM_VERSION = '${web}'`);
  out = out.replace(/CLOUD_PLATFORM_SEMVER = '[^']+'/, `CLOUD_PLATFORM_SEMVER = '${semver}'`);
  out = out.replace(/web: '[^']+'/, `web: '${web}'`);
  out = out.replace(/engine: '[^']+'/, `engine: '${web}-engine'`);
  out = out.replace(/cloud: '[^']+'/, `cloud: '${web}-cloud'`);
  out = out.replace(/semver: '[^']+'/, `semver: '${semver}'`);
  if (studio) out = out.replace(/studio: '[^']+'/, `studio: '${studio}'`);
  if (mobile) out = out.replace(/mobile: '[^']+'/, `mobile: '${mobile}'`);
  return out;
}

export function bumpWebVersionTs(text, { semver, web, studio, mobile }) {
  let out = text;
  out = out.replace(/PLATFORM_VERSION = '[^']+'/, `PLATFORM_VERSION = '${web}'`);
  out = out.replace(/PLATFORM_SEMVER = '[^']+'/, `PLATFORM_SEMVER = '${semver}'`);
  out = out.replace(/(web:\s*\{[\s\S]*?version:\s*)'[^']+'/, `$1'${web}'`);
  out = out.replace(/(web:\s*\{[\s\S]*?buildTag:\s*)'[^']+'/, `$1'web-${web}-${semver}'`);
  out = out.replace(/(engine:\s*\{[\s\S]*?version:\s*)'[^']+'/, `$1'${web}-engine'`);
  out = out.replace(/(engine:\s*\{[\s\S]*?buildTag:\s*)'[^']+'/, `$1'engine-wasm-${semver}'`);
  out = out.replace(/(cloud:\s*\{[\s\S]*?version:\s*)'[^']+'/, `$1'${web}-cloud'`);
  out = out.replace(/(cloud:\s*\{[\s\S]*?buildTag:\s*)'[^']+'/, `$1'cf-worker-${semver}'`);
  if (studio) {
    out = out.replace(/(studio:\s*\{[\s\S]*?version:\s*)'[^']+'/, `$1'${studio}'`);
    out = out.replace(/(studio:\s*\{[\s\S]*?buildTag:\s*)'[^']+'/, `$1'studio-${studio.replace(/-creator$/, '')}-${semver}'`);
  }
  if (mobile) {
    out = out.replace(/(mobile:\s*\{[\s\S]*?version:\s*)'[^']+'/, `$1'${mobile}'`);
    out = out.replace(/(mobile:\s*\{[\s\S]*?buildTag:\s*)'[^']+'/, `$1'tauri-cap-${mobile.replace(/-mobile$/, '')}'`);
  }
  out = out.replace(/semver:\s*'[^']+'/g, `semver: '${semver}'`);
  return out;
}

export function bumpManifestDefaults(text, { semver, web, studio }) {
  let out = text;
  out = out.replace(/playerVersion = '[^']+'/, `playerVersion = '${web}'`);
  out = out.replace(/parseArg\('--player-version', '[^']+'\)/, `parseArg('--player-version', '${web}')`);
  out = out.replace(/semver = '[^']+'/, `semver = '${semver}'`);
  out = out.replace(/parseArg\('--semver', '[^']+'\)/, `parseArg('--semver', '${semver}')`);
  if (studio) {
    out = out.replace(/studioVersion = '[^']+'/, `studioVersion = '${studio}'`);
    out = out.replace(/parseArg\('--studio-version', '[^']+'\)/, `parseArg('--studio-version', '${studio}')`);
  }
  return out;
}

export function runBump(root, { semver, web, studio = null, mobile = null, native = false }) {
  if (!/^\d+\.\d+\.\d+$/.test(semver)) throw new Error(`Invalid --semver: ${semver}`);
  if (!/^\d+\.\d+\.\d+$/.test(web)) throw new Error(`Invalid --web: ${web}`);

  const updated = [];
  const rewrite = (rel, fn) => {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) return;
    const prev = fs.readFileSync(abs, 'utf8');
    const next = fn(prev);
    if (next !== prev) {
      fs.writeFileSync(abs, next);
      updated.push(rel);
    }
  };

  for (const pkg of ['package.json', 'mochi/package.json', 'mochi-cloud/package.json']) {
    rewrite(pkg, (t) => bumpPackageJson(t, semver));
  }
  rewrite('mochi-cloud/src/config/version.ts', (t) => bumpCloudVersionTs(t, { semver, web, studio, mobile }));
  rewrite('mochi/src/config/version.ts', (t) => bumpWebVersionTs(t, { semver, web, studio, mobile }));

  if (native) {
    rewrite('scripts/gen-release-manifest.mjs', (t) => bumpManifestDefaults(t, { semver, web, studio }));
    rewrite('mochi-native/src-tauri/Cargo.toml', (t) => t.replace(/^version = "[^"]+"/m, `version = "${semver}"`));
    rewrite('mochi-native/src-tauri/tauri.conf.json', (t) => bumpPackageJson(t, semver));
    rewrite('mochi-native/src-tauri/tauri.player.conf.json', (t) => bumpPackageJson(t, web));
    if (studio) {
      rewrite('mochi-native/src-tauri/tauri.studio.conf.json', (t) => bumpPackageJson(t, studio));
    }
  }
  return updated;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const semver = parseArg(args, '--semver');
  const web = parseArg(args, '--web');
  const studio = parseArg(args, '--studio');
  const mobile = parseArg(args, '--mobile');
  const native = args.includes('--native');
  if (!semver || !web) {
    console.error('Usage: node scripts/bump-version.mjs --semver <x.y.z> --web <yy.m.p> [--studio <ver>] [--mobile <ver>] [--native]');
    process.exit(1);
  }
  const root = path.resolve(import.meta.dirname, '..');
  const files = runBump(root, { semver, web, studio, mobile, native });
  console.log(`Updated ${files.length} files to ${web} (${semver}):\n  ${files.join('\n  ')}`);
}
