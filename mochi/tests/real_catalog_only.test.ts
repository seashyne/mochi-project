// The Player catalog lists only games that real creators published.
// Guards against demo or fallback games returning to the shipped code.

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..', 'src');
const APP_TSX = readFileSync(join(SRC, 'App.tsx'), 'utf-8');
const LANDING_HERO = readFileSync(join(SRC, 'components', 'LandingHero.tsx'), 'utf-8');

const SEEDED_IDENTIFIERS = [
  'neon-sky-obby',
  'starforge-tycoon',
  'cyber-drift-arena',
  'game_obby_01',
  'game_tycoon_02',
  'game_arena_03'
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry !== 'vendor') out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|json|html|css)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('real games only in the shipped catalog', () => {
  it('no fallback game catalog ships with the app', () => {
    expect(existsSync(join(SRC, 'api', 'catalogDefaults.ts'))).toBe(false);
    expect(APP_TSX).toContain('useState<GameSummary[]>([])');
    expect(APP_TSX).not.toContain('INITIAL_GAMES');
  });

  it('shipped code never references the seeded demo games', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const content = readFileSync(file, 'utf-8');
      for (const identifier of SEEDED_IDENTIFIERS) {
        if (content.includes(identifier)) violations.push(`${file}: ${identifier}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('shipped code never imports test fixtures', () => {
    const offenders = sourceFiles(SRC)
      .map((file) => ({ file, content: readFileSync(file, 'utf-8') }))
      .filter(({ content }) => /from\s+['"][^'"]*(\/tests\/|catalogFixtures)/.test(content))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it('the landing page shows an explicit empty state when no game is published', () => {
    expect(LANDING_HERO).toContain('t.pages.noWorldsFound');
    expect(LANDING_HERO).not.toContain('t.landing.defaultDesc}</div>');
  });
});
