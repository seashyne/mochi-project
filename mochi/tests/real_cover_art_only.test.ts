// Published games show only cover art their creator uploaded.
// Guards against stock artwork or heuristic cover fallbacks returning to the app.

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { resolveGameThumbnail } from '../src/components/home/gameThumbHelpers';
import type { GameSummary } from '../src/api/types';

const BASE_GAME: GameSummary = {
  id: 'g1',
  slug: 'parkour',
  title: 'Parkour',
  description: 'A 3D parkour course',
  creatorId: 'usr_test_creator_001',
  thumbnailUrl: null,
  status: 'published',
  playCount: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z'
};

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const LANDING = join(ROOT, 'public', 'landing');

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

describe('creator-supplied cover art only', () => {
  it('ships no stock game cover images', () => {
    const stock = readdirSync(LANDING).filter((file) => /^thumb-.*\.(jpg|png|webp)$/.test(file));
    expect(stock).toEqual([]);
    expect(existsSync(join(LANDING, 'hero-valley.jpg'))).toBe(true);
  });

  it('shipped code never references a stock cover path', () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => readFileSync(file, 'utf-8').includes('/landing/thumb-'))
      .map((file) => file);
    expect(offenders).toEqual([]);
  });

  it('resolves only the thumbnailUrl from the API', () => {
    expect(resolveGameThumbnail(BASE_GAME)).toBeNull();
    expect(resolveGameThumbnail({ ...BASE_GAME, thumbnailUrl: 'https://assets.tonnam.online/covers/parkour.jpg' }))
      .toBe('https://assets.tonnam.online/covers/parkour.jpg');
  });
});
