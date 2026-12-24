// Moderation bookkeeping for scanned clothing uploads: refusing re-uploads of
// taken-down artwork, and holding flagged garments for a human moderator.

import type { ClothingScanResult } from './clothingImageScan';

/**
 * True when these exact bytes already back an asset an admin blocked. Hashing
 * is content-addressed, so a re-upload of a taken-down garment is caught even
 * under a new name, price or creator account.
 */
export async function isBlockedArtworkHash(db: D1Database, hash: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT a.asset_id FROM asset_files f
         JOIN asset_access_keys k ON k.file_id = f.id
         JOIN avatar_assets a ON a.access_id = k.access_id
        WHERE f.hash = ? AND a.status = 'blocked'
        LIMIT 1`
    )
    .bind(hash)
    .first<{ asset_id: string }>();
  return Boolean(row);
}

export interface ClothingFlagRecord {
  assetId: string;
  creatorId: string;
  creatorUsername: string;
  reason: string;
  code: string;
  metrics: ClothingScanResult['metrics'];
}

/**
 * Records an automated hold: an audit record for the trail, and a row in the
 * same moderation queue humans already work through. The reporter is the
 * scanner itself, so the queue never pretends a player filed it.
 */
export async function recordClothingFlag(
  db: D1Database,
  record: ClothingFlagRecord,
  now: string
): Promise<void> {
  const details = JSON.stringify({ code: record.code, reason: record.reason, metrics: record.metrics });
  await db
    .prepare(
      `INSERT INTO audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
       VALUES (?, 'system', 'content-scan', 'avatar_asset.scan_flagged', 'avatar_asset', ?, ?, ?)`
    )
    .bind(`al_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, record.assetId, details, now)
    .run();

  await db
    .prepare(
      `INSERT INTO player_reports
         (id, reporter_id, reporter_username, target_type, target_user_id, target_username, game_id, room_id, category, description, status, created_at)
       VALUES (?, 'system', 'content-scan', 'asset', ?, ?, NULL, NULL, 'inappropriate', ?, 'open', ?)`
    )
    .bind(
      `rep_${crypto.randomUUID()}`,
      record.assetId,
      record.creatorUsername,
      `Automated scan held this garment for review: ${record.reason}`,
      now
    )
    .run();
}
