// Player reports on wearable assets (avatar_assets registry rows).
// Rows land in the existing player_reports queue (target_type='asset') so the
// Admin Portal moderation queue picks them up without a separate table.

export const ASSET_REPORT_WHY = ['inappropriate', 'stolen_art', 'spam', 'bug', 'other'] as const;

export type AssetReportWhy = (typeof ASSET_REPORT_WHY)[number];

export const ASSET_REPORT_MIN_DESCRIPTION = 5;
export const ASSET_REPORT_MAX_DESCRIPTION = 1000;
export const ASSET_REPORT_DAILY_CAP = 10;

export interface AssetReportInput {
  assetId: string;
  why: AssetReportWhy;
  description: string;
  reporter: { id: string; username: string };
}

export interface AssetReportResult {
  id: string;
  createdAt: string;
}

export async function hasOpenAssetReport(
  db: D1Database,
  reporterId: string,
  assetId: string
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT id FROM player_reports
        WHERE reporter_id = ? AND target_type = 'asset' AND target_user_id = ? AND status = 'open'
        LIMIT 1`
    )
    .bind(reporterId, assetId)
    .first<{ id: string }>();
  return Boolean(row);
}

export async function countRecentAssetReports(
  db: D1Database,
  reporterId: string,
  nowIso: string
): Promise<number> {
  const cutoff = new Date(Date.parse(nowIso) - 24 * 60 * 60 * 1000).toISOString();
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM player_reports
        WHERE reporter_id = ? AND target_type = 'asset' AND created_at >= ?`
    )
    .bind(reporterId, cutoff)
    .first<{ cnt: number }>();
  return Number(row?.cnt ?? 0);
}

export async function createAssetReport(
  db: D1Database,
  input: AssetReportInput,
  nowIso: string
): Promise<AssetReportResult> {
  const id = `rep_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO player_reports
         (id, reporter_id, reporter_username, target_type, target_user_id, target_username, game_id, room_id, category, description, status, created_at)
       VALUES (?, ?, ?, 'asset', ?, NULL, NULL, NULL, ?, ?, 'open', ?)`
    )
    .bind(
      id,
      input.reporter.id,
      input.reporter.username,
      input.assetId,
      input.why,
      input.description,
      nowIso
    )
    .run();
  return { id, createdAt: nowIso };
}
