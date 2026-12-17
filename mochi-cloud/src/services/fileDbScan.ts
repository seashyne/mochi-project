// Upload-time file row transitions: following replacement bytes and recording
// the scan verdict. Split from fileDb so each file stays under the size cap.

/** New bytes landed for this file: follow the newest version's object key. */
export async function updateFileObjectKey(
  db: D1Database,
  fileId: string,
  objectKey: string,
  hash: string,
  sizeBytes: number,
  contentType: string,
  now: string
): Promise<void> {
  await db
    .prepare(
      'UPDATE asset_files SET object_key = ?, hash = ?, size_bytes = ?, content_type = ?, scan_status = ? , updated_at = ? WHERE id = ?'
    )
    .bind(objectKey, hash, sizeBytes, contentType, 'pending', now, fileId)
    .run();
}

/** Sets the upload-time scan verdict; 'clean' unblocks marketplace listing. */
export async function markScanStatus(
  db: D1Database,
  fileId: string,
  status: 'pending' | 'clean' | 'flagged'
): Promise<void> {
  await db
    .prepare('UPDATE asset_files SET scan_status = ? WHERE id = ?')
    .bind(status, fileId)
    .run();
}
