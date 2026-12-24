// Cover image (PNG/JPG/WebP or 3D viewport snapshot) and Video Preview/Trailer (MP4/WebM)
// uploader for the Studio Publish screen. Uses studio-* semantic tokens and motion utilities.

import React, { useRef, useState } from 'react';
import { Camera, Film, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { assetsApi } from '../../api/assets';
import { useOptionalI18n } from '../../i18n/context';
import { enStudio } from '../../i18n/locales/enStudio';

const MAX_COVER_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export interface StudioPublishMediaSectionProps {
  token?: string | null;
  slug: string;
  coverUrl: string | null;
  previewVideoUrl: string | null;
  onCoverChange: (url: string | null) => void;
  onPreviewVideoChange: (url: string | null) => void;
  onCaptureThumbnail?: () => string | null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export const StudioPublishMediaSection: React.FC<StudioPublishMediaSectionProps> = ({
  token,
  slug,
  coverUrl,
  previewVideoUrl,
  onCoverChange,
  onPreviewVideoChange,
  onCaptureThumbnail
}) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingKind, setUploadingKind] = useState<'cover' | 'video' | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const cleanPrefix = slug.trim() || 'mochi-game';

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError(null);
    if (file.size > MAX_COVER_BYTES) {
      setMediaError(`${studioT.publishMediaTooLarge} (10 MB)`);
      return;
    }
    setUploadingKind('cover');
    try {
      if (token) {
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const uploaded = await assetsApi.uploadBlob(file, {
          filename: `${cleanPrefix}-cover.${ext}`,
          contentType: file.type || 'image/jpeg',
          token
        });
        onCoverChange(uploaded.publicUrl);
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        onCoverChange(dataUrl);
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Cover upload failed');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError(null);
    if (!token) {
      setMediaError(studioT.publishMediaAuthHint);
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setMediaError(`${studioT.publishMediaTooLarge} (50 MB)`);
      return;
    }
    setUploadingKind('video');
    try {
      const ext = file.type.includes('webm') || file.name.endsWith('.webm') ? 'webm' : 'mp4';
      const uploaded = await assetsApi.uploadBlob(file, {
        filename: `${cleanPrefix}-trailer.${ext}`,
        contentType: file.type || (ext === 'webm' ? 'video/webm' : 'video/mp4'),
        token
      });
      onPreviewVideoChange(uploaded.publicUrl);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Video upload failed');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleCapture3D = () => {
    setMediaError(null);
    const snap = onCaptureThumbnail?.();
    if (snap) onCoverChange(snap);
  };

  return (
    <div
      data-testid="studio-publish-media"
      className="bg-studio-panel border border-studio-border/55 rounded-xl p-4 space-y-4"
    >
      <div className="flex items-center gap-2 border-b border-studio-border/50 pb-2.5">
        <ImageIcon className="w-4 h-4 text-studio-accent" />
        <h3 className="text-xs font-bold text-studio-text">{studioT.publishMediaTitle}</h3>
      </div>

      {mediaError && (
        <div className="p-2.5 rounded-lg bg-studio-danger/10 border border-studio-danger/30 text-xs text-studio-danger">
          {mediaError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4">
        {/* Cover Image (16:9) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-studio-muted">{studioT.publishCoverLabel}</span>
            {coverUrl && (
              <button
                type="button"
                onClick={() => onCoverChange(null)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-studio-muted hover:text-studio-danger transition-studio-transform duration-fast ease-studio-out"
              >
                <Trash2 className="w-3 h-3" />
                <span>{studioT.publishMediaRemoveBtn}</span>
              </button>
            )}
          </div>

          <div className="aspect-video w-full rounded-xl overflow-hidden bg-studio-card border border-studio-border flex items-center justify-center">
            {coverUrl ? (
              <img src={coverUrl} alt={studioT.publishCoverLabel} className="w-full h-full object-cover" />
            ) : (
              <div className="px-4 text-center space-y-1.5">
                <ImageIcon className="w-6 h-6 text-studio-muted mx-auto opacity-70" />
                <p className="text-[11px] text-studio-muted leading-snug">{studioT.publishCoverEmpty}</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleCoverUpload(e)}
            />
            <button
              type="button"
              disabled={uploadingKind !== null}
              onClick={() => coverInputRef.current?.click()}
              className="flex-1 py-2 px-3 rounded-xl bg-studio-card hover:bg-studio-card/80 border border-studio-border text-studio-text text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out disabled:opacity-60"
            >
              {uploadingKind === 'cover' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploadingKind === 'cover' ? studioT.publishMediaUploading : studioT.publishCoverUploadBtn}</span>
            </button>
            {onCaptureThumbnail && (
              <button
                type="button"
                disabled={uploadingKind !== null}
                onClick={handleCapture3D}
                className="py-2 px-3 rounded-xl bg-studio-card hover:bg-studio-card/80 border border-studio-border text-studio-text text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{studioT.publishCoverCaptureBtn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Preview Video / Trailer (MP4 / WebM) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-studio-muted">{studioT.publishVideoLabel}</span>
            {previewVideoUrl && (
              <button
                type="button"
                onClick={() => onPreviewVideoChange(null)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-studio-muted hover:text-studio-danger transition-studio-transform duration-fast ease-studio-out"
              >
                <Trash2 className="w-3 h-3" />
                <span>{studioT.publishMediaRemoveBtn}</span>
              </button>
            )}
          </div>

          <div className="aspect-video w-full rounded-xl overflow-hidden bg-studio-card border border-studio-border flex items-center justify-center">
            {previewVideoUrl ? (
              <video
                src={previewVideoUrl}
                poster={coverUrl || undefined}
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="px-4 text-center space-y-1.5">
                <Film className="w-6 h-6 text-studio-muted mx-auto opacity-70" />
                <p className="text-[11px] text-studio-muted leading-snug">{studioT.publishVideoEmpty}</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm"
              className="hidden"
              onChange={(e) => void handleVideoUpload(e)}
            />
            <button
              type="button"
              disabled={uploadingKind !== null}
              onClick={() => videoInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-xl bg-studio-card hover:bg-studio-card/80 border border-studio-border text-studio-text text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out disabled:opacity-60"
            >
              {uploadingKind === 'video' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
              <span>{uploadingKind === 'video' ? studioT.publishMediaUploading : studioT.publishVideoUploadBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
