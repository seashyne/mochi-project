// D1 data layer for asset versions. Uploads append immutable version rows that
// point at content-addressed bytes; the file id (and its access id) stay put.

export interface AssetVersionRecord {
  id: string;
  fileId: string;
  version: number;
  objectKey: string;
  hash: string;
  sizeBytes: number;
  contentType: string;
  note: string | null;
  createdAt: string;
}

interface VersionRow {
  id: string;
  file_id: string;
  version: number;
  object_key: string;
  hash: string;
  size_bytes: number;
  content_type: string;
  note: string | null;
  created_at: string;
}

function mapVersion(row: VersionRow): AssetVersionRecord {
  return {
    id: row.id,
    fileId: row.file_id,
    version: row.version,
    objectKey: row.object_key,
    hash: row.hash,
    sizeBytes: row.size_bytes,
    contentType: row.content_type,
    note: row.note,
    createdAt: row.created_at
  };
}

export function buildVersionId(fileId: string, version: number): string {
  const clean = fileId.replace(/^fil_/, '');
  return `ver_${clean}_${version}`;
}

export async function findVersions(
  db: D1Database,
  fileId: string,
  limit = 20
): Promise<AssetVersionRecord[]> {
  const rows = await db
    .prepare('SELECT * FROM asset_versions WHERE file_id = ? ORDER BY version DESC LIMIT ?')
    .bind(fileId, limit)
    .all<VersionRow>();
  return (rows.results || []).map(mapVersion);
}

export async function findVersionById(db: D1Database, id: string): Promise<AssetVersionRecord | null> {
  const row = await db.prepare('SELECT * FROM asset_versions WHERE id = ? LIMIT 1').bind(id).first<VersionRow>();
  return row ? mapVersion(row) : null;
}

export async function findCurrentVersion(db: D1Database, fileId: string): Promise<AssetVersionRecord | null> {
  const row = await db
    .prepare('SELECT * FROM asset_versions WHERE file_id = ? ORDER BY version DESC LIMIT 1')
    .bind(fileId)
    .first<VersionRow>();
  return row ? mapVersion(row) : null;
}

/**
 * Appends a new version row (or returns the existing one when the bytes are
 * unchanged) and advances `asset_files.current_version_id`. Called by the
 * upload pipeline for both the first upload and later replacements.
 */
export async function appendAssetVersion(
  db: D1Database,
  input: {
    fileId: string;
    objectKey: string;
    hash: string;
    sizeBytes: number;
    contentType: string;
    note?: string;
  },
  now: string
): Promise<AssetVersionRecord> {
  const existing = await db
    .prepare('SELECT * FROM asset_versions WHERE file_id = ? AND hash = ? LIMIT 1')
    .bind(input.fileId, input.hash)
    .first<VersionRow>();
  if (existing) return mapVersion(existing);

  const latest = await db
    .prepare('SELECT COALESCE(MAX(version), 0) AS v FROM asset_versions WHERE file_id = ?')
    .bind(input.fileId)
    .first<{ v: number }>();
  const version = (latest?.v ?? 0) + 1;
  const id = buildVersionId(input.fileId, version);
  await db
    .prepare(
      `INSERT INTO asset_versions (id, file_id, version, object_key, hash, size_bytes, content_type, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, input.fileId, version, input.objectKey, input.hash, input.sizeBytes, input.contentType, input.note ?? null, now)
    .run();
  await db
    .prepare('UPDATE asset_files SET current_version_id = ?, updated_at = ? WHERE id = ?')
    .bind(id, now, input.fileId)
    .run();
  return {
    id,
    fileId: input.fileId,
    version,
    objectKey: input.objectKey,
    hash: input.hash,
    sizeBytes: input.sizeBytes,
    contentType: input.contentType,
    note: input.note ?? null,
    createdAt: now
  };
}
