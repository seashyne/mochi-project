// Generates `releases/latest.json` and SHA256SUMS metadata from built native installers
// so `/download` and `mochi_check_update` point to verified artifacts on assets.tonnam.online.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

export function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export function classifyArtifact(fileName) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('sha256sums.txt') || lower.endsWith('.json') || lower.endsWith('.sig')) return null;
  const app = lower.includes('studio') ? 'studio' : lower.includes('player') ? 'player' : null;
  if (!app) return null;

  if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
    return { os: 'windows', app, priority: lower.endsWith('-setup.exe') || lower.endsWith('.exe') ? 2 : 1 };
  }
  if (lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.rpm')) {
    const priority = lower.endsWith('.appimage') ? 3 : lower.endsWith('.deb') ? 2 : 1;
    return { os: 'linux', app, priority };
  }
  if (lower.endsWith('.apk') || lower.endsWith('.aab')) {
    return { os: 'android', app, priority: lower.endsWith('.apk') ? 2 : 1 };
  }
  return null;
}

export function buildReleaseManifest({
  dir,
  baseUrl = 'https://assets.tonnam.online/releases',
  playerVersion = '26.2.2',
  studioVersion = '26.1.2-creator',
  semver = '0.2.2',
  publishedAt = new Date().toISOString()
}) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const releasePrefix = `${cleanBase}/v${playerVersion}`;
  const files = walkFiles(dir).sort();
  const best = { windows: {}, linux: {}, android: {} };
  const checksumLines = [];

  for (const fullPath of files) {
    const name = path.basename(fullPath);
    const meta = classifyArtifact(name);
    if (!meta) continue;
    const digest = sha256File(fullPath);
    checksumLines.push(`${digest}  ${name}`);
    const slot = best[meta.os];
    const current = slot[meta.app];
    if (!current || meta.priority > current.priority) {
      slot[meta.app] = {
        name,
        url: `${releasePrefix}/${encodeURIComponent(name)}`,
        sha256: digest,
        priority: meta.priority
      };
    }
  }

  const artifacts = {};
  for (const osKey of ['windows', 'linux', 'android']) {
    const p = best[osKey].player;
    const s = best[osKey].studio;
    if (!p && !s) continue;
    artifacts[osKey] = {
      ...(p ? { playerUrl: p.url, playerSha256: p.sha256 } : {}),
      ...(s ? { studioUrl: s.url, studioSha256: s.sha256 } : {}),
      sha256: p?.sha256 ?? s?.sha256
    };
  }

  return {
    manifest: {
      playerVersion,
      studioVersion,
      semver,
      publishedAt,
      artifacts
    },
    checksumsText: checksumLines.join('\n') + (checksumLines.length ? '\n' : '')
  };
}

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.resolve(parseArg('--dir', 'release-staging'));
  const outPath = path.resolve(parseArg('--out', path.join(dir, 'latest.json')));
  const sumsPath = path.resolve(parseArg('--sums', path.join(dir, 'SHA256SUMS.txt')));
  const baseUrl = parseArg('--base-url', 'https://assets.tonnam.online/releases');
  const playerVersion = parseArg('--player-version', '26.2.2');
  const studioVersion = parseArg('--studio-version', '26.1.2-creator');
  const semver = parseArg('--semver', '0.2.2');

  const { manifest, checksumsText } = buildReleaseManifest({ dir, baseUrl, playerVersion, studioVersion, semver });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);
  if (checksumsText) fs.writeFileSync(sumsPath, checksumsText);
  console.log(`Generated release manifest: ${outPath} (${Object.keys(manifest.artifacts).join(', ') || 'no artifacts'})`);
}
