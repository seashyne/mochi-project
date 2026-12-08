// D1 persistence for active sessions & devices sharing the same Mochi account.

export type SessionSurface = 'player' | 'studio' | 'mobile';

export interface AccountSessionRecord {
  id: string;
  userId: string;
  deviceLabel: string;
  surface: SessionSurface;
  ipHint: string | null;
  revoked: boolean;
  createdAt: string;
  lastSeenAt: string;
}

interface AccountSessionRow {
  id: string;
  user_id: string;
  device_label: string;
  surface: string;
  ip_hint: string | null;
  revoked: number;
  created_at: string;
  last_seen_at: string;
}

const SESSION_ONLINE_MS = 180_000;

export function parseDeviceLabel(userAgent: string | undefined, explicitLabel?: string): string {
  const custom = (explicitLabel || '').trim().slice(0, 64);
  if (custom) return custom;
  const ua = (userAgent || '').toLowerCase();
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('firefox/')
      ? 'Firefox'
      : ua.includes('chrome/') || ua.includes('crios/')
        ? 'Chrome'
        : ua.includes('safari/')
          ? 'Safari'
          : 'Mochi App';
  const os = ua.includes('android')
    ? 'Android'
    : ua.includes('iphone') || ua.includes('ipad')
      ? 'iOS'
      : ua.includes('windows')
        ? 'Windows'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Device';
  return `${browser} · ${os}`;
}

export function maskIpHint(rawIp: string | undefined | null): string | null {
  const ip = (rawIp || '').trim();
  if (!ip) return null;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.*`;
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}:*` : 'IPv6';
  }
  return ip.slice(0, 32);
}

export function normalizeSurface(raw: unknown): SessionSurface {
  if (raw === 'studio' || raw === 'mobile') return raw;
  return 'player';
}

function mapRow(row: AccountSessionRow): AccountSessionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    deviceLabel: row.device_label || 'Web Browser',
    surface: normalizeSurface(row.surface),
    ipHint: row.ip_hint ?? null,
    revoked: Number(row.revoked) === 1,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at
  };
}

export async function upsertAccountSession(
  db: D1Database,
  input: {
    id: string;
    userId: string;
    deviceLabel: string;
    surface: SessionSurface;
    ipHint?: string | null;
  }
): Promise<AccountSessionRecord | null> {
  try {
    const now = new Date().toISOString();
    const id = input.id.slice(0, 80);
    const label = input.deviceLabel.trim().slice(0, 64) || 'Web Browser';
    const ipHint = input.ipHint ? input.ipHint.slice(0, 48) : null;
    await db
      .prepare(
        `INSERT INTO account_sessions (id, user_id, device_label, surface, ip_hint, revoked, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           device_label = COALESCE(NULLIF(excluded.device_label, ''), account_sessions.device_label),
           surface = excluded.surface,
           ip_hint = COALESCE(excluded.ip_hint, account_sessions.ip_hint),
           last_seen_at = excluded.last_seen_at`
      )
      .bind(id, input.userId, label, input.surface, ipHint, now, now)
      .run();

    return {
      id,
      userId: input.userId,
      deviceLabel: label,
      surface: input.surface,
      ipHint,
      revoked: false,
      createdAt: now,
      lastSeenAt: now
    };
  } catch {
    return null;
  }
}

export async function listActiveAccountSessions(
  db: D1Database,
  userId: string,
  currentSessionId?: string | null
): Promise<(AccountSessionRecord & { online: boolean; isCurrent: boolean })[]> {
  try {
    const res = await db
      .prepare(
        `SELECT id, user_id, device_label, surface, ip_hint, revoked, created_at, last_seen_at
           FROM account_sessions
          WHERE user_id = ? AND revoked = 0
          ORDER BY last_seen_at DESC
          LIMIT 24`
      )
      .bind(userId)
      .all<AccountSessionRow>();
    const now = Date.now();
    return (res.results || []).map((row) => {
      const mapped = mapRow(row);
      const lastMs = Date.parse(mapped.lastSeenAt);
      return {
        ...mapped,
        online: Number.isFinite(lastMs) && now - lastMs <= SESSION_ONLINE_MS,
        isCurrent: Boolean(currentSessionId && mapped.id === currentSessionId)
      };
    });
  } catch {
    return [];
  }
}

export async function revokeAccountSession(
  db: D1Database,
  userId: string,
  sessionId: string
): Promise<boolean> {
  try {
    const res = await db
      .prepare(`UPDATE account_sessions SET revoked = 1 WHERE id = ? AND user_id = ?`)
      .bind(sessionId, userId)
      .run();
    return Boolean(res.meta && res.meta.changes && res.meta.changes > 0);
  } catch {
    return false;
  }
}

export async function isSessionRevoked(db: D1Database, sessionId: string): Promise<boolean> {
  try {
    const row = await db
      .prepare(`SELECT revoked FROM account_sessions WHERE id = ? LIMIT 1`)
      .bind(sessionId)
      .first<{ revoked: number }>();
    return Number(row?.revoked ?? 0) === 1;
  } catch {
    return false;
  }
}
