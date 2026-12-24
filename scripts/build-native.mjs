#!/usr/bin/env node
// npm convenience entry. The Player can also be built with Cargo and the
// Android SDK directly, without Node, a web build, or a development server.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const cwd = path.resolve(import.meta.dirname, '../mochi-player-native');
const [mode, ...args] = process.argv.slice(2);
const bin = path.join(homedir(), '.cargo', 'bin');
const env = { ...process.env };
if (existsSync(bin)) env.PATH = [bin, env.PATH].join(path.delimiter);

function run(program, argv) {
  const child = spawnSync(program, argv, { cwd, env, stdio: 'inherit' });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
}

if (mode === 'studio') {
  run(process.execPath, [path.join(import.meta.dirname, 'build-webview.mjs'), mode, ...args]);
} else if (mode === 'android') {
  run('bash', ['android/build.sh', ...args]);
} else if (mode === 'player') {
  const dev = args.includes('--dev');
  const target = args.indexOf('--target');
  const bundles = args.indexOf('--bundles');
  const flags = args.filter((_, i) => ![target, bundles].some(j => j >= 0 && j + 1 === i));
  if (flags.some(arg => !['--dev', '--target', '--bundles', '--skip-web'].includes(arg)) ||
      (target >= 0 && !args[target + 1]) ||
      (bundles >= 0 && (args[bundles + 1] !== 'deb' || dev || process.platform !== 'linux'))) {
    throw new Error('Usage: player [--dev] [--target TRIPLE] [--bundles deb]. For Tauri packages use legacy:build:player.');
  }
  const cargo = [dev ? 'run' : 'build', '--locked', '--bin', 'mochi-player-native'];
  if (!dev) cargo.push('--release');
  if (target >= 0) cargo.push('--target', args[target + 1]);
  run('cargo', cargo);
  if (!process.exitCode && bundles >= 0) {
    run('bash', ['tools/package-deb.sh', ...(target >= 0 ? [args[target + 1]] : [])]);
  }
} else {
  console.error('Usage: node scripts/build-native.mjs <player|studio|android> [options]');
  process.exitCode = 2;
}
