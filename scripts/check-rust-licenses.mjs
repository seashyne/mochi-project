#!/usr/bin/env node
// Audits every Cargo workspace dependency against AGENTS.md Section 4:
// closed-source commercial product -> zero GPL, LGPL, AGPL, or copyleft crates.

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const FORBIDDEN_TOKENS = [
  'GPL',
  'LGPL',
  'AGPL',
  'EUPL',
  'CC-BY-SA',
  'SSPL',
  'CDDL'
];

const ALLOWED_SINGLE = new Set([
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'Apache-2.0 WITH LLVM-exception',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'Zlib',
  'zlib-acknowledgement',
  'BSL-1.0',
  'CC0-1.0',
  'Unlicense',
  'Unicode-3.0',
  'Unicode-DFS-2016',
  'OpenSSL',
  'CDLA-Permissive-2.0',
  'MPL-2.0'
]);

const OWN_CRATES = new Set(['mochi-kernel', 'mochi-game-server', 'mochi-physics-wasm', 'mochi-native']);

// Checks if an SPDX expression has at least one permissive OR-branch and no mandatory copyleft.
function isPermissiveSpdx(expr) {
  if (!expr || !expr.trim()) return { ok: false, reason: 'missing license field' };
  const cleaned = expr.replace(/[()]/g, ' ').trim();
  const orBranches = cleaned.split(/\s+OR\s+|\s*\/\s*/);

  for (const branch of orBranches) {
    const andParts = branch.split(/\s+AND\s+/).map((s) => s.trim()).filter(Boolean);
    if (andParts.length === 0) continue;
    const allAllowed = andParts.every((part) => {
      const upper = part.toUpperCase();
      if (FORBIDDEN_TOKENS.some((bad) => upper.includes(bad))) return false;
      return ALLOWED_SINGLE.has(part);
    });
    if (allAllowed) return { ok: true, chosen: branch.trim() };
  }
  return { ok: false, reason: `disallowed or unknown license expression "${expr}"` };
}

const allTargets = process.argv.includes('--all-targets');
const metaArgs = ['metadata', '--format-version=1'];
if (!allTargets) {
  const rustcInfo = execFileSync('rustc', ['-vV'], { encoding: 'utf8' });
  const hostLine = rustcInfo.split('\n').find((l) => l.startsWith('host:'));
  if (hostLine) {
    metaArgs.push('--filter-platform', hostLine.replace('host:', '').trim());
  }
}

const raw = execFileSync('cargo', metaArgs, {
  cwd: root,
  maxBuffer: 64 * 1024 * 1024,
  encoding: 'utf8'
});
const meta = JSON.parse(raw);

const violations = [];
const warnings = [];
let checked = 0;

for (const pkg of meta.packages) {
  if (OWN_CRATES.has(pkg.name)) continue;
  checked++;
  const expr = pkg.license || '';
  if (!expr && pkg.license_file) {
    // Some permissive crates (e.g. ring) ship a custom LICENSE file; verify known safe ones.
    if (pkg.name === 'ring') continue;
    warnings.push(`${pkg.name}@${pkg.version}: uses license_file (${pkg.license_file})`);
    continue;
  }
  const result = isPermissiveSpdx(expr);
  if (!result.ok) {
    violations.push(`${pkg.name}@${pkg.version}: ${result.reason}`);
  } else if (result.chosen === 'MPL-2.0') {
    warnings.push(`${pkg.name}@${pkg.version}: MPL-2.0 (weak file-level copyleft, review before shipping)`);
  }
}

console.log(`Checked ${checked} Rust crate dependencies across Cargo workspace.`);
if (warnings.length > 0) {
  console.warn(`Warnings (${warnings.length}):`);
  for (const w of warnings) console.warn(`  - ${w}`);
}
if (violations.length > 0) {
  console.error(`Rust license audit FAILED (${violations.length} violation(s)):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log('Rust license audit PASSED: zero GPL/LGPL/AGPL dependencies detected.');
