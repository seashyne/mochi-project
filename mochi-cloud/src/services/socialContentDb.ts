// D1 persistence helpers for platform announcements, read status, and Mochi Plus memberships.

export interface AnnouncementRecord {
  id: string;
  tag: string;
  title: string;
  body: string;
  date: string;
  isRead: boolean;
}

export interface PlusMembershipRecord {
  active: boolean;
  tier: string;
  startedAt: string | null;
}

export async function listAnnouncements(
  db: D1Database,
  userId?: string | null
): Promise<AnnouncementRecord[]> {
  const res = await db
    .prepare(
      `SELECT a.id, a.tag, a.title, a.body, a.published_at,
              CASE WHEN r.announcement_id IS NOT NULL THEN 1 ELSE 0 END AS is_read
         FROM announcements a
         LEFT JOIN announcement_reads r ON r.announcement_id = a.id AND r.user_id = ?
        ORDER BY a.published_at DESC, a.created_at DESC
        LIMIT 30`
    )
    .bind(userId ?? '')
    .all<{
      id: string;
      tag: string;
      title: string;
      body: string;
      published_at: string;
      is_read: number;
    }>();

  return (res.results || []).map((row) => ({
    id: row.id,
    tag: row.tag,
    title: row.title,
    body: row.body,
    date: row.published_at,
    isRead: row.is_read === 1
  }));
}

export async function markAnnouncementsRead(
  db: D1Database,
  userId: string,
  ids: string[]
): Promise<void> {
  const now = new Date().toISOString();
  for (const id of ids.slice(0, 50)) {
    const clean = String(id).trim();
    if (!clean) continue;
    await db
      .prepare(`INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id, read_at) VALUES (?, ?, ?)`)
      .bind(userId, clean, now)
      .run();
  }
}

export async function getPlusStatus(
  db: D1Database,
  userId: string
): Promise<PlusMembershipRecord> {
  const row = await db
    .prepare(`SELECT tier, status, started_at FROM mochi_plus_memberships WHERE user_id = ? LIMIT 1`)
    .bind(userId)
    .first<{ tier: string; status: string; started_at: string }>();

  return {
    active: row?.status === 'active',
    tier: row?.tier ?? 'plus',
    startedAt: row?.started_at ?? null
  };
}

export async function setPlusStatus(
  db: D1Database,
  userId: string,
  active: boolean
): Promise<PlusMembershipRecord> {
  const now = new Date().toISOString();
  const status = active ? 'active' : 'cancelled';
  await db
    .prepare(
      `INSERT INTO mochi_plus_memberships (user_id, tier, status, started_at, updated_at)
       VALUES (?, 'plus', ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`
    )
    .bind(userId, status, now, now)
    .run();

  return getPlusStatus(db, userId);
}
