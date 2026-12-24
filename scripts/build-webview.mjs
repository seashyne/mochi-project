#!/usr/bin/env node
// Legacy Tauri WebView runner (Windows, Linux, Android).
// Usage:
//   node scripts/build-webview.mjs player [--dev] [--bundles deb,appimage] [--skip-web]
//   node scripts/build-webview.mjs studio [--dev] [--bundles deb,appimage] [--skip-web]
//   node scripts/build-webview.mjs android [--dev] [--apk] [--aab] [--skip-web]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const tauriDir = path.join(root, 'mochi-native', 'src-tauri');
const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
const envPath = process.env.PATH || '';
const childEnv = {
  ...process.env,
  PATH: fs.existsSync(cargoBin) && !envPath.includes(cargoBin)
    ? `${cargoBin}${path.delimiter}${envPath}`
    : envPath
};

const args = process.argv.slice(2);
const mode = args[0];

if (!['player', 'studio', 'android'].includes(mode)) {
  console.error('Usage: node scripts/build-webview.mjs <player|studio|android> [--dev] [--bundles ...] [--skip-web]');
  process.exit(1);
}

const isDev = args.includes('--dev');
const skipWeb = args.includes('--skip-web');
const bundleIdx = args.indexOf('--bundles');
const bundles = bundleIdx >= 0 ? args[bundleIdx + 1] : null;
const wantApk = args.includes('--apk');
const wantAab = args.includes('--aab');

const isWindows = process.platform === 'win32';
// Node on Windows refuses to spawn .cmd shims (npx.cmd) without a shell, and the
// shell joins arguments with spaces, so quote any argument that contains one.
const shellQuote = (value) => (isWindows && /[\s"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);

function run(cmd, cmdArgs, cwd = root) {
  console.log(`> ${cmd} ${cmdArgs.join(' ')}`);
  execFileSync(cmd, cmdArgs.map(shellQuote), {
    cwd,
    stdio: 'inherit',
    env: childEnv,
    shell: isWindows
  });
}

if (!isDev && !skipWeb) {
  const webScript = mode === 'studio' ? 'build:studio' : 'build:player';
  if (mode === 'player') run('npm', ['run', 'legacy:build:desktop', '--workspace=mochi'], root);
  else run('npm', ['run', webScript], root);
}

const configFile = mode === 'studio'
  ? path.join(tauriDir, 'tauri.studio.conf.json')
  : path.join(tauriDir, 'tauri.player.conf.json');

if (!fs.existsSync(configFile)) {
  console.error(`Missing Tauri config: ${configFile}`);
  process.exit(1);
}

const tauriBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const baseArgs = ['--yes', '@tauri-apps/cli@2'];

if (mode === 'android') {
  const androidSub = isDev ? 'dev' : 'build';
  const cliArgs = [...baseArgs, 'android', androidSub, '--config', path.basename(configFile)];
  if (!isDev && wantApk && !wantAab) cliArgs.push('--apk');
  if (!isDev && wantAab && !wantApk) cliArgs.push('--aab');
  run(tauriBin, cliArgs, tauriDir);
} else {
  const sub = isDev ? 'dev' : 'build';
  const cliArgs = [...baseArgs, sub, '--config', path.basename(configFile)];
  if (mode === 'player' && !isDev && !skipWeb) cliArgs.push('--config', 'tauri.desktop.conf.json');
  if (!isDev && bundles) {
    cliArgs.push('--bundles', bundles);
  }
  run(tauriBin, cliArgs, tauriDir);
}
