// Creator KYC profiles for DevEx eligibility. Only masked legal names and the
// last four ID digits are stored; raw identity documents never reach D1.

export type KycStatus = 'pending' | 'verified' | 'rejected';

export interface KycProfile {
  userId: string;
  status: KycStatus;
  fullNameMasked: string;
  taxCountry: string;
  idLast4: string;
  verifiedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  updatedAt: string;
}

interface KycRow {
  user_id: string;
  status: KycStatus;
  full_name_masked: string;
  tax_country: string;
  id_last4: string;
  verified_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  updated_at: string;
}

function mapKyc(row: KycRow): KycProfile {
  return {
    userId: row.user_id,
    status: row.status,
    fullNameMasked: row.full_name_masked,
    taxCountry: row.tax_country,
    idLast4: row.id_last4,
    verifiedAt: row.verified_at,
    reviewedBy: row.reviewed_by,
    reviewNote: row.review_note,
    updatedAt: row.updated_at
  };
}

export function maskFullName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  return parts
    .map((part) => `${part.charAt(0).toUpperCase()}${'*'.repeat(Math.max(2, Math.min(6, part.length - 1)))}`)
    .join(' ');
}

export function extractIdLast4(idNumber: string): string {
  const digits = String(idNumber ?? '').replace(/\D/g, '');
  return digits.slice(-4);
}

export async function getKycProfile(db: D1Database, userId: string): Promise<KycProfile | null> {
  const row = await db
    .prepare('SELECT * FROM creator_kyc_profiles WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first<KycRow>();
  return row ? mapKyc(row) : null;
}

export async function submitKycProfile(
  db: D1Database,
  userId: string,
  input: { fullName: string; taxCountry?: string; idNumber: string }
): Promise<KycProfile> {
  const fullName = String(input.fullName ?? '').trim();
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('Full legal name is required');
  }
  const last4 = extractIdLast4(input.idNumber);
  if (last4.length < 4) {
    throw new Error('ID number must contain at least 4 digits');
  }
  const countryRaw = String(input.taxCountry ?? 'TH').trim().toUpperCase();
  const taxCountry = /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : 'TH';
  const masked = maskFullName(fullName);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO creator_kyc_profiles
         (user_id, status, full_name_masked, tax_country, id_last4, verified_at, reviewed_by, review_note, updated_at)
       VALUES (?, 'pending', ?, ?, ?, NULL, NULL, NULL, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         status = 'pending',
         full_name_masked = excluded.full_name_masked,
         tax_country = excluded.tax_country,
         id_last4 = excluded.id_last4,
         verified_at = NULL,
         reviewed_by = NULL,
         review_note = NULL,
         updated_at = excluded.updated_at`
    )
    .bind(userId, masked, taxCountry, last4, now)
    .run();

  return {
    userId,
    status: 'pending',
    fullNameMasked: masked,
    taxCountry,
    idLast4: last4,
    verifiedAt: null,
    reviewedBy: null,
    reviewNote: null,
    updatedAt: now
  };
}

export async function listKycQueue(db: D1Database, status = 'pending'): Promise<KycProfile[]> {
  const res = await db
    .prepare('SELECT * FROM creator_kyc_profiles WHERE status = ? ORDER BY updated_at ASC LIMIT 100')
    .bind(status)
    .all<KycRow>();
  return (res.results ?? []).map(mapKyc);
}

export async function reviewKycProfile(
  db: D1Database,
  userId: string,
  action: 'verify' | 'reject',
  admin: { id: string; username: string },
  note?: string
): Promise<KycProfile | null> {
  const existing = await getKycProfile(db, userId);
  if (!existing) return null;
  const now = new Date().toISOString();
  const status: KycStatus = action === 'verify' ? 'verified' : 'rejected';
  const cleanNote = (note ?? '').trim().slice(0, 200) || null;
  const verifiedAt = action === 'verify' ? now : null;

  await db
    .prepare(
      `UPDATE creator_kyc_profiles
          SET status = ?, verified_at = ?, reviewed_by = ?, review_note = ?, updated_at = ?
        WHERE user_id = ?`
    )
    .bind(status, verifiedAt, admin.username, cleanNote, now, userId)
    .run();

  await db
    .prepare(
      `INSERT INTO admin_audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, 'kyc', ?, ?, ?)`
    )
    .bind(
      `aud_${crypto.randomUUID().slice(0, 12)}`,
      admin.id,
      admin.username,
      `kyc_${action}`,
      userId,
      `status=${status}${cleanNote ? `,note=${cleanNote}` : ''}`,
      now
    )
    .run();

  return { ...existing, status, verifiedAt, reviewedBy: admin.username, reviewNote: cleanNote, updatedAt: now };
}
