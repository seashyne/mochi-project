// Helper functions for resumable multipart asset upload routes.

import { MochiEnv } from '../types/env';
import { appendAssetVersion } from '../services/assetVersionDb';
import {
  AssetUploadTokenPayload,
  verifyUploadToken
} from '../services/assetPipeline';
import { kindFromContentType, registerUploadedFile } from '../services/fileDb';
import { markScanStatus } from '../services/fileDbScan';
import { isInlineSafeContentType } from '../services/assetPipeline';
import { issueAccessKey } from '../services/assetAccessKeysDb';

export interface UploadRegistrationResult {
  registered: boolean;
  fileId?: string;
  accessKey?: string;
}

export function readUploadToken(c: {
  req: { header: (name: string) => string | undefined };
}): string | undefined {
  return c.req.header('X-Upload-Token');
}

export async function registerUpload(
  env: MochiEnv,
  info: {
    userId: string;
    key: string;
    filename?: string;
    contentType: string;
    sizeBytes: number;
    sha256?: string;
  }
): Promise<UploadRegistrationResult> {
  if (!env.DB) return { registered: false };
  try {
    const now = new Date().toISOString();
    const registered = await registerUploadedFile(env.DB, {
      id: crypto.randomUUID(),
      ownerId: info.userId,
      folderId: null,
      name: info.filename || 'asset',
      kind: kindFromContentType(info.contentType, info.filename),
      objectKey: info.key,
      hash: info.sha256 || '',
      sizeBytes: info.sizeBytes,
      contentType: info.contentType,
      visibility: 'private',
      createdAt: now,
      updatedAt: now
    });
    // Every stored object gets its access id immediately so scenes can only
    // reference content that has actually finished uploading.
    const key = await issueAccessKey(env.DB, registered.id, registered.ownerId, now);
    if (isInlineSafeContentType(info.contentType)) {
      await markScanStatus(env.DB, registered.id, 'clean');
    }
    await appendAssetVersion(env.DB, {
      fileId: registered.id,
      objectKey: registered.objectKey,
      hash: registered.hash,
      sizeBytes: registered.sizeBytes,
      contentType: registered.contentType,
      note: 'upload'
    }, now);
    return {
      registered: true,
      fileId: registered.id,
      accessKey: key.accessId
    };
  } catch {
    // Bytes are already stored; a registry failure must not fail the upload.
    return { registered: false };
  }
}

export async function requireUploadToken(
  env: MochiEnv,
  token: string | undefined,
  key: string | undefined,
  uploadId: string | undefined
): Promise<AssetUploadTokenPayload | null> {
  const payload = await verifyUploadToken(env, token);
  if (!payload || !key || !uploadId) return null;
  if (payload.key !== key || payload.uploadId !== uploadId) return null;
  return payload;
}

export type MultipartGuard =
  | { ok: true; bucket: R2Bucket; payload: AssetUploadTokenPayload }
  | { ok: false; status: 401 | 503; message: string };

// Shared preamble for the part/complete/abort routes: require R2 multipart
// support plus a token bound to the exact key and uploadId being addressed.
export async function guardMultipart(
  env: MochiEnv,
  token?: string,
  key?: string,
  uploadId?: string
): Promise<MultipartGuard> {
  const bucket = env.ASSETS as R2Bucket | undefined;
  if (!bucket || typeof bucket.resumeMultipartUpload !== 'function') {
    return {
      ok: false,
      status: 503,
      message: 'R2 multipart upload is not configured'
    };
  }
  const payload = await requireUploadToken(env, token, key, uploadId);
  return payload
    ? { ok: true, bucket, payload }
    : { ok: false, status: 401, message: 'Invalid or expired upload token' };
}
