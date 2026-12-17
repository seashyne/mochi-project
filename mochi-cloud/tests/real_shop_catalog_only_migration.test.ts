// Migration 0037: the avatar shop lists only items that real creators published.
// Every migration runs against a real in-memory SQLite database, so the seeded
// accessories from migrations 0012 and 0027 must be gone once the schema is built.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMigratedSqliteD1 } from './sqliteD1Harness';

const SEEDED_IDS = [
  'hat_cyber_beanie', 'hat_cap_classic', 'hat_crown_royal', 'hat_halo_neon',
  'hat_horns_imp', 'hat_bucket_studio', 'shirt_tee_plain', 'shirt_space_cadet',
  'shirt_stripes_racer', 'shirt_hoodie_zip', 'shirt_vest_tech', 'shirt_jacket_denim',
  'hair_spikes', 'hair_ponytail', 'face_shades', 'back_wings', 'back_pack',
  'pants_cargo', 'pants_stripe', 'emote_wave', 'emote_dance'
];
const PLACEHOLDERS = SEEDED_IDS.map(() => '?').join(', ');
const MIGRATION_0037 = readFileSync(
  path.resolve(__dirname, '..', 'migrations', '0037_remove_seeded_shop_catalog.sql'),
  'utf8'
);

async function countRows(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const result = await db.prepare(sql).bind(...params).all<{ id: string }>();
  return result.results.length;
}

async function insertSeedItem(db: D1Database, createdAt: string): Promise<void> {
  await db.prepare(
    `INSERT INTO shop_items (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
     VALUES ('hat_cyber_beanie', 'usr_admin_master_001', 'hat', 'Cyber Beanie', 'Seed', 40, 'approved',
             'hat_cyber_beanie', NULL, 0, ?, ?)`
  ).bind(createdAt, createdAt).run();
}

describe('real shop catalog only (migration 0037)', () => {
  it('removes the seeded accessories but keeps the first-party theme presets', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const seeded = await countRows(db, `SELECT id FROM shop_items WHERE id IN (${PLACEHOLDERS})`, ...SEEDED_IDS);
      const themes = await countRows(db, "SELECT id FROM shop_items WHERE slot = 'theme'");
      expect(seeded).toBe(0);
      expect(themes).toBe(8);
    } finally {
      close();
    }
  });

  it('removes inventory, trade offers and the item of an untouched seed', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await insertSeedItem(db, '2026-11-10T00:00:00.000Z');
      await db.prepare(
        `INSERT INTO inventory (user_id, item_id, acquired_at, price_paid)
         VALUES ('usr_test_player_002', 'hat_cyber_beanie', '2026-11-11T00:00:00.000Z', 40)`
      ).run();
      await db.prepare(
        `INSERT INTO trade_offers (id, sender_id, recipient_id, item_id, item_name, status, created_at, updated_at)
         VALUES ('trade_seed', 'usr_admin_master_001', 'usr_test_player_002', 'hat_cyber_beanie',
                 'Cyber Beanie', 'open', '2026-11-12T00:00:00.000Z', '2026-11-12T00:00:00.000Z')`
      ).run();

      await db.exec(MIGRATION_0037);

      expect(await countRows(db, 'SELECT id FROM shop_items WHERE id = ?', 'hat_cyber_beanie')).toBe(0);
      expect(await countRows(db, 'SELECT item_id FROM inventory WHERE item_id = ?', 'hat_cyber_beanie')).toBe(0);
      expect(await countRows(db, 'SELECT id FROM trade_offers WHERE id = ?', 'trade_seed')).toBe(0);
    } finally {
      close();
    }
  });

  it('keeps an item a creator republished under a seeded id', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await insertSeedItem(db, '2026-12-01T00:00:00.000Z');
      await db.prepare(
        `INSERT INTO inventory (user_id, item_id, acquired_at, price_paid)
         VALUES ('usr_test_player_002', 'hat_cyber_beanie', '2026-12-02T00:00:00.000Z', 40)`
      ).run();

      await db.exec(MIGRATION_0037);

      expect(await countRows(db, 'SELECT id FROM shop_items WHERE id = ?', 'hat_cyber_beanie')).toBe(1);
      expect(await countRows(db, 'SELECT item_id FROM inventory WHERE item_id = ?', 'hat_cyber_beanie')).toBe(1);
    } finally {
      close();
    }
  });

  it('keeps the immutable coin ledger', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await db.prepare(
        `INSERT INTO coin_ledger (id, user_id, delta, balance_after, reason, ref_id, created_at)
         VALUES ('ledger_seed', 'usr_test_player_002', -40, 2460, 'purchase', 'hat_cyber_beanie',
                 '2026-11-11T00:00:00.000Z')`
      ).run();

      await db.exec(MIGRATION_0037);

      expect(await countRows(db, 'SELECT id FROM coin_ledger WHERE id = ?', 'ledger_seed')).toBe(1);
    } finally {
      close();
    }
  });
});
