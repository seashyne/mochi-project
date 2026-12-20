// Migration 0035: the catalog lists only games that real creators published.
// Every migration runs against a real in-memory SQLite database, so the seeded
// demo games from migrations 0006 and 0009 must be gone once the schema is built.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMigratedSqliteD1 } from './sqliteD1Harness';

const SEEDED_GAME_IDS = ['game_obby_01', 'game_tycoon_02', 'game_arena_03'];
const PLACEHOLDERS = SEEDED_GAME_IDS.map(() => '?').join(', ');
const MIGRATION_0035 = readFileSync(
  path.resolve(__dirname, '..', 'migrations', '0035_remove_seeded_demo_games.sql'),
  'utf8'
);

async function countRows(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const result = await db.prepare(sql).bind(...params).all<{ id: string }>();
  return result.results.length;
}

describe('real games only (migration 0035)', () => {
  it('removes the seeded demo games and their versions', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const games = await countRows(db, `SELECT id FROM games WHERE id IN (${PLACEHOLDERS})`, ...SEEDED_GAME_IDS);
      const versions = await countRows(
        db,
        `SELECT id FROM game_versions WHERE game_id IN (${PLACEHOLDERS})`,
        ...SEEDED_GAME_IDS
      );
      expect(games).toBe(0);
      expect(versions).toBe(0);
    } finally {
      close();
    }
  });

  it('removes game-scoped rows of an untouched seeded game', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await db.prepare(
        `INSERT INTO games (id, slug, title, creator_id, status, current_version_id, play_count, created_at, updated_at)
         VALUES ('game_obby_01', 'neon-sky-obby', 'Seeded Obby', 'usr_admin_master_001', 'published', 'ver_obby_01_v1', 1420,
                 '2026-11-08T00:00:00.000Z', '2026-11-08T00:00:00.000Z')`
      ).run();
      await db.prepare(
        `INSERT INTO game_versions (id, game_id, version_number, changelog, bundle_url, manifest_json, status, published_at, created_at)
         VALUES ('ver_obby_01_v1', 'game_obby_01', 'v1.2.0', 'Seed', 'https://example.invalid/b.json', '{}', 'published',
                 '2026-11-08T00:00:00.000Z', '2026-11-08T00:00:00.000Z')`
      ).run();
      await db.prepare(
        `INSERT INTO player_data (id, game_id, user_id, data_key, value_json, updated_at)
         VALUES ('pd_seed', 'game_obby_01', 'usr_test_player_002', 'coins', '5', '2026-11-08T00:00:00.000Z')`
      ).run();
      await db.prepare(
        `INSERT INTO private_servers (id, game_id, owner_id, access_code, created_at)
         VALUES ('ps_seed', 'game_obby_01', 'usr_test_player_002', 'SEEDCODE', '2026-11-08T00:00:00.000Z')`
      ).run();

      await db.exec(MIGRATION_0035);

      expect(await countRows(db, 'SELECT id FROM games WHERE id = ?', 'game_obby_01')).toBe(0);
      expect(await countRows(db, 'SELECT id FROM game_versions WHERE id = ?', 'ver_obby_01_v1')).toBe(0);
      expect(await countRows(db, 'SELECT id FROM player_data WHERE id = ?', 'pd_seed')).toBe(0);
      expect(await countRows(db, 'SELECT id FROM private_servers WHERE id = ?', 'ps_seed')).toBe(0);
    } finally {
      close();
    }
  });

  it('keeps a game that a creator republished under a seeded id', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await db.prepare(
        `INSERT INTO games (id, slug, title, creator_id, status, current_version_id, created_at, updated_at)
         VALUES ('game_obby_01', 'neon-sky-obby', 'My Real Obby', 'usr_admin_master_001', 'published', 'ver_real_999',
                 '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`
      ).run();
      await db.prepare(
        `INSERT INTO player_data (id, game_id, user_id, data_key, value_json, updated_at)
         VALUES ('pd_real', 'game_obby_01', 'usr_test_player_002', 'coins', '5', '2026-12-01T00:00:00.000Z')`
      ).run();

      await db.exec(MIGRATION_0035);

      expect(await countRows(db, 'SELECT id FROM games WHERE id = ?', 'game_obby_01')).toBe(1);
      expect(await countRows(db, 'SELECT id FROM player_data WHERE id = ?', 'pd_real')).toBe(1);
    } finally {
      close();
    }
  });
});
