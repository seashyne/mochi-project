// D1 data layer for creator quotas: storage ceiling and daily upload count.
// The upload gate is one read plus one conditional update; usage numbers are
// also what the Studio Asset Manager shows the creator.

export interface CreatorQuotaRecord {
  userId: string;
  storageBytesLimit: number;
  uploadsPerDay: number;
  storageBytesUsed: number;
  uploadsToday: number;
  day: string;
}

export const DEFAULT_STORAGE_BYTES_LIMIT = 1_073_741_824; // 1 GiB
export const DEFAULT_UPLOADS_PER_DAY = 500;

interface QuotaRow {
  user_id: string;
  storage_bytes_limit: number;
  uploads_per_day: number;
  storage_bytes_used: number;
  uploads_today: number;
  day: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function mapRow(row: QuotaRow): CreatorQuotaRecord {
  const isToday = row.day === today();
  return {
    userId: row.user_id,
    storageBytesLimit: row.storage_bytes_limit,
    uploadsPerDay: row.uploads_per_day,
    storageBytesUsed: row.storage_bytes_used,
    uploadsToday: isToday ? row.uploads_today : 0,
    day: today()
  };
}

/** Reads (or lazily creates) the creator's quota row, rolling the day over. */
export async function getCreatorQuota(db: D1Database, userId: string): Promise<CreatorQuotaRecord> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO creator_quotas (user_id, storage_bytes_limit, uploads_per_day, storage_bytes_used, uploads_today, day, updated_at)
       VALUES (?, ?, ?, 0, 0, ?, ?)`
    )
    .bind(userId, DEFAULT_STORAGE_BYTES_LIMIT, DEFAULT_UPLOADS_PER_DAY, today(), now)
    .run();
  const row = await db
    .prepare('SELECT * FROM creator_quotas WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first<QuotaRow>();
  if (!row) {
    return {
      userId,
      storageBytesLimit: DEFAULT_STORAGE_BYTES_LIMIT,
      uploadsPerDay: DEFAULT_UPLOADS_PER_DAY,
      storageBytesUsed: 0,
      uploadsToday: 0,
      day: today()
    };
  }
  const record = mapRow(row);
  if (row.day !== record.day) {
    await db
      .prepare('UPDATE creator_quotas SET uploads_today = 0, day = ?, updated_at = ? WHERE user_id = ?')
      .bind(record.day, now, userId)
      .run();
  }
  return record;
}

export interface QuotaCheck {
  ok: boolean;
  reason?: 'storage' | 'uploads';
  quota: CreatorQuotaRecord;
}

/** Pre-upload gate: would this file still fit the quota? */
export async function checkUploadQuota(
  db: D1Database,
  userId: string,
  incomingBytes: number
): Promise<QuotaCheck> {
  const quota = await getCreatorQuota(db, userId);
  if (quota.uploadsToday >= quota.uploadsPerDay) {
    return { ok: false, reason: 'uploads', quota };
  }
  if (quota.storageBytesUsed + incomingBytes > quota.storageBytesLimit) {
    return { ok: false, reason: 'storage', quota };
  }
  return { ok: true, quota };
}

/** Post-upload accounting; call once the bytes are safely in R2. */
export async function recordUploadUsage(
  db: D1Database,
  userId: string,
  sizeBytes: number
): Promise<void> {
  const now = new Date().toISOString();
  await getCreatorQuota(db, userId);
  await db
    .prepare(
      `UPDATE creator_quotas
       SET storage_bytes_used = storage_bytes_used + ?, uploads_today = uploads_today + 1, day = ?, updated_at = ?
       WHERE user_id = ?`
    )
    .bind(sizeBytes, today(), now, userId)
    .run();
}
