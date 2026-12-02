// Reusable Cloudflare R2 upload hook for creator-authored Custom Skyboxes
// (.exr, .hdr, 360-degree images) and Custom PBR Texture maps (.png, .jpg, .webp).
// Uploads via /api/v1/assets/multipart/*, sets visibility to 'unlisted' for
// immediate WebGL/Player readability, and resolves the registered acc_* access id.

import { useCallback, useState } from 'react';
import { assetsApi } from '@/api/assets';
import { assetLibraryApi } from '@/api/assetLibrary';
import { inferAssetMimeType } from '@/api/multipartUpload';
import type { CustomSkyboxFormat } from '@/engine/environment/environmentTypes';

export type CreatorUploadMode = 'skybox' | 'pbr';

export interface CreatorUploadedAsset {
  accessId: string;
  fileId: string;
  url: string;
  name: string;
  contentType: string;
  format: CustomSkyboxFormat;
}

const SKYBOX_EXTS = new Set(['exr', 'hdr', 'png', 'jpg', 'jpeg', 'webp']);
const PBR_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const MAX_SKYBOX_BYTES = 50 * 1024 * 1024;
const MAX_PBR_BYTES = 16 * 1024 * 1024;

function extOf(name: string): string {
  const clean = name.split('?')[0].split('#')[0];
  return clean.includes('.') ? clean.slice(clean.lastIndexOf('.') + 1).toLowerCase() : '';
}

export function classifyUploadedFormat(filename: string, contentType: string): CustomSkyboxFormat {
  const ext = extOf(filename);
  const mime = contentType.toLowerCase();
  if (ext === 'exr' || mime === 'image/x-exr') return 'exr';
  if (ext === 'hdr' || mime === 'image/vnd.radiance') return 'hdr';
  return 'image';
}

export function validateCreatorUploadFile(file: File, mode: CreatorUploadMode): string | null {
  const ext = extOf(file.name);
  if (ext === 'svg' || file.type.toLowerCase() === 'image/svg+xml') {
    return 'SVG files are not allowed for 3D textures or skyboxes.';
  }
  const allowed = mode === 'skybox' ? SKYBOX_EXTS : PBR_EXTS;
  if (!allowed.has(ext)) {
    return mode === 'skybox'
      ? 'Unsupported skybox file. Use .exr, .hdr, .png, .jpg, or .webp.'
      : 'Unsupported texture file. Use .png, .jpg, or .webp.';
  }
  const limit = mode === 'skybox' ? MAX_SKYBOX_BYTES : MAX_PBR_BYTES;
  if (file.size <= 0 || file.size > limit) {
    return `File size must be under ${Math.round(limit / (1024 * 1024))} MB.`;
  }
  return null;
}

export async function uploadCreatorAssetToR2(
  file: File,
  token: string,
  mode: CreatorUploadMode,
  onProgress?: (ratio: number) => void
): Promise<CreatorUploadedAsset> {
  const err = validateCreatorUploadFile(file, mode);
  if (err) throw new Error(err);

  const contentType = inferAssetMimeType(file.name, file.type);
  const uploaded = await assetsApi.uploadBlob(file, {
    filename: file.name,
    contentType,
    token,
    onProgress: (state) => {
      if (state.totalBytes > 0) onProgress?.(Math.min(1, state.uploadedBytes / state.totalBytes));
    }
  });

  const { keys } = await assetLibraryApi.listAccessKeys(token);
  const matched =
    keys.find((k) => k.objectKey === uploaded.assetKey) ??
    (uploaded.accessKey ? keys.find((k) => k.accessId === uploaded.accessKey) : undefined);

  const fileId = matched?.fileId ?? uploaded.fileId ?? '';
  const accessId = matched?.accessId ?? uploaded.accessKey ?? '';
  if (fileId && matched?.visibility !== 'unlisted' && matched?.visibility !== 'public') {
    await assetLibraryApi.updateFile(fileId, { visibility: 'unlisted' }, token);
  }

  return {
    accessId,
    fileId,
    url: matched?.url || uploaded.publicUrl,
    name: file.name,
    contentType: matched?.contentType || uploaded.contentType || contentType,
    format: classifyUploadedFormat(file.name, contentType)
  };
}

export function useCreatorAssetUpload(token?: string | null) {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File, mode: CreatorUploadMode): Promise<CreatorUploadedAsset | null> => {
      setError(null);
      if (!token) {
        setError('Sign in to upload custom assets to Cloudflare R2.');
        return null;
      }
      setIsUploading(true);
      setProgress(0);
      try {
        return await uploadCreatorAssetToR2(file, token, mode, setProgress);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed.');
        return null;
      } finally {
        setIsUploading(false);
        setProgress(0);
      }
    },
    [token]
  );

  return { upload, isUploading, progress, error, clearError: () => setError(null) };
}
