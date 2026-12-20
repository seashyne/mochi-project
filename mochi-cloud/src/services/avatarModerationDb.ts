// Admin operations on the wearable asset registry: list every status, move an
// asset between active, delisted and blocked, and write an audit record.
//
//   active   - in the catalog, purchasable, equippable.
//   delisted - off sale: hidden from the catalog, purchases refused, owners
//              keep wearing what they already own.
//   blocked  - moderation takedown: hidden everywhere, nobody can wear it.

import {
  mapAvatarAssetRow,
  type AssetStatus,
  type AvatarAssetRecord,
  type AvatarAssetRow
} from './avatarAssetDb';

export const ADMIN_ASSET_STATUSES: ReadonlySet<string> = new Set(['active', 'delisted', 'blocked']);

export interface AdminActor {
  id: string;
  username: string;
}

export interface AdminAvatarAssetList {
  items: AvatarAssetRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminAvatarAssetQuery {
  status?: string;
  slot?: string;
  query?: string;
  page?: number;
  limit?: number;
}

export async function listAdminAvatarAssets(
  db: D1Database,
  options: AdminAvatarAssetQuery = {}
): Promise<AdminAvatarAssetList> {
  const page = Math.max(1, Math.trunc(options.page || 1));
  const limit = Math.min(Math.max(Math.trunc(options.limit || 20), 1), 60);
  const where: string[] = [];
  const bindings: unknown[] = [];

  if (options.status && ADMIN_ASSET_STATUSES.has(options.status)) {
    where.push('status = ?');
    bindings.push(options.status);
  }
  if (options.slot) {
    where.push('slot = ?');
    bindings.push(options.slot);
  }
  const search = options.query?.trim();
  if (search) {
    where.push('(asset_id LIKE ? OR display_name LIKE ?)');
    bindings.push(`%${search}%`, `%${search}%`);
  }

  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM avatar_assets ${clause}`)
    .bind(...bindings)
    .first<{ total: number }>();
  const rows = await db
    .prepare(`SELECT * FROM avatar_assets ${clause} ORDER BY updated_at DESC, asset_id LIMIT ? OFFSET ?`)
    .bind(...bindings, limit, (page - 1) * limit)
    .all<AvatarAssetRow>();

  return {
    items: (rows.results || []).map(mapAvatarAssetRow),
    total: Number(totalRow?.total ?? 0),
    page,
    limit
  };
}

/** Changes an asset's status and records who did it. Returns null for unknown ids. */
export async function setAdminAvatarAssetStatus(
  db: D1Database,
  assetId: string,
  status: AssetStatus,
  actor: AdminActor,
  reason?: string
): Promise<AvatarAssetRecord | null> {
  const existing = await db
    .prepare('SELECT * FROM avatar_assets WHERE asset_id = ?')
    .bind(assetId)
    .first<AvatarAssetRow>();
  if (!existing) return null;

  const now = new Date().toISOString();
  const cleanReason = (reason ?? '').trim().slice(0, 280);

  await db
    .prepare('UPDATE avatar_assets SET status = ?, updated_at = ? WHERE asset_id = ?')
    .bind(status, now, assetId)
    .run();

  const auditId = `al_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  await db
    .prepare(
      `INSERT INTO audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, 'avatar_asset', ?, ?, ?)`
    )
    .bind(
      auditId,
      actor.id,
      actor.username,
      `avatar_asset.${status}`,
      assetId,
      JSON.stringify({ previousStatus: existing.status, reason: cleanReason }),
      now
    )
    .run();

  return mapAvatarAssetRow({ ...existing, status, updated_at: now });
}
