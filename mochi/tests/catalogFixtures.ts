// Shared sample games for the portal and catalog test suites. Not a test file itself.
// The Player app ships no fallback games: the catalog shows only games that real
// creators created and published. These records exist so components can be
// rendered with data in tests and must never be imported from src/.

import type { GameSummary } from '../src/api/types';

export const INITIAL_GAMES: GameSummary[] = [
  {
    id: 'game_obby_01',
    slug: 'neon-sky-obby',
    title: 'Neon Sky Obby',
    description: 'High-altitude 3D parkour course with moving platforms, jump pads, and races.',
    creatorId: 'usr_test_creator_001',
    thumbnailUrl: null,
    status: 'published',
    playCount: 1420,
    createdAt: '2026-11-07T00:00:00.000Z',
    updatedAt: '2026-11-07T00:00:00.000Z',
    currentVersion: 'v1.2.0'
  },
  {
    id: 'game_tycoon_02',
    slug: 'starforge-tycoon',
    title: 'Starforge Tycoon',
    description: 'Build modular orbital stations, harvest asteroids, and trade resources.',
    creatorId: 'usr_test_creator_002',
    thumbnailUrl: null,
    status: 'published',
    playCount: 980,
    createdAt: '2026-11-07T00:00:00.000Z',
    updatedAt: '2026-11-07T00:00:00.000Z',
    currentVersion: 'v1.0.4'
  },
  {
    id: 'game_arena_03',
    slug: 'cyber-drift-arena',
    title: 'Cyber Drift 3D',
    description: 'Physics-driven vehicle arena with custom impulse boosters and matchmaking.',
    creatorId: 'usr_test_creator_001',
    thumbnailUrl: null,
    status: 'published',
    playCount: 2150,
    createdAt: '2026-11-07T00:00:00.000Z',
    updatedAt: '2026-11-07T00:00:00.000Z',
    currentVersion: 'v1.1.0'
  }
];
