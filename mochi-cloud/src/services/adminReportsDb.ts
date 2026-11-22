// D1 Trust & Safety queue operations for AdminPortal Reports Queue (M33).

import type { ReportRow } from '../routes/reports';

export type ModerationAction = 'resolve' | 'dismiss' | 'ban_user' | 'suspend_game';

export async function listAdminReports(
  db: D1Database,
  opts: { status?: string; page?: number; limit?: number }
): Promise<{ reports: Array<Record<string, unknown>>; total: number }> {
  const status = opts.status?.trim();
  const limit = Math.max(1, Math.min(50, opts.limit ?? 20));
  const offset = (Math.max(1, opts.page ?? 1) - 1) * limit;

  const where = status && status !== 'all' ? 'WHERE status = ?' : '';
  const bindings = status && status !== 'all' ? [status] : [];

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM player_reports ${where}`)
    .bind(...bindings)
    .first<{ cnt: number }>();

  const rows = await db
    .prepare(
      `SELECT id, reporter_id, reporter_username, target_type, target_user_id, target_username,
              game_id, room_id, category, description, status, created_at
         FROM player_reports ${where}
        ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
    .bind(...bindings, limit, offset)
    .all<ReportRow>();

  return {
    total: Number(totalRow?.cnt ?? 0),
    reports: (rows.results ?? []).map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterUsername: r.reporter_username,
      targetType: r.target_type,
      targetUserId: r.target_user_id,
      targetUsername: r.target_username,
      gameId: r.game_id,
      roomId: r.room_id,
      category: r.category,
      description: r.description,
      status: r.status,
      createdAt: r.created_at
    }))
  };
}

export async function resolveAdminReport(
  db: D1Database,
  reportId: string,
  action: ModerationAction,
  admin: { id: string; username: string }
): Promise<{ id: string; status: string; action: ModerationAction } | null> {
  const row = await db
    .prepare(
      `SELECT id, target_user_id, game_id, status FROM player_reports WHERE id = ? LIMIT 1`
    )
    .bind(reportId)
    .first<{ id: string; target_user_id: string | null; game_id: string | null; status: string }>();

  if (!row) return null;

  const nextStatus = action === 'dismiss' ? 'dismissed' : 'resolved';
  const now = new Date().toISOString();

  await db
    .prepare(`UPDATE player_reports SET status = ? WHERE id = ?`)
    .bind(nextStatus, reportId)
    .run();

  if (action === 'ban_user' && row.target_user_id) {
    await db.prepare(`UPDATE users SET is_banned = 1, updated_at = ? WHERE id = ?`).bind(now, row.target_user_id).run();
  }
  if (action === 'suspend_game' && row.game_id) {
    await db.prepare(`UPDATE games SET status = 'rejected', updated_at = ? WHERE id = ?`).bind(now, row.game_id).run();
  }

  const logId = `aud_${crypto.randomUUID().slice(0, 12)}`;
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, 'report', ?, ?, ?)`
    )
    .bind(logId, admin.id, admin.username, `report_${action}`, reportId, `status=${nextStatus}`, now)
    .run();

  return { id: reportId, status: nextStatus, action };
}
