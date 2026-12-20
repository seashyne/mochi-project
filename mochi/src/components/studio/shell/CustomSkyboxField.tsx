// Creator-uploaded Custom Skybox (.exr, .hdr, 360-degree image) upload and
// quick-select section mounted inside SkyboxPickerField.

import React, { useRef } from 'react';
import { AlertCircle, Loader2, Upload, X } from 'lucide-react';
import type { CustomSkyboxFormat } from '@/engine/environment/environmentTypes';
import { useAuthStore } from '@/store/useAuthStore';
import { classifyUploadedFormat, useCreatorAssetUpload } from '../assets/useCreatorAssetUpload';
import { useUploadedTextures } from '../assets/useUploadedTextures';

export interface CustomSkyboxPatch {
  customSkyboxUrl?: string;
  customSkyboxAccessId?: string;
  customSkyboxFormat?: CustomSkyboxFormat;
}

export interface CustomSkyboxFieldProps {
  token?: string | null;
  customSkyboxUrl?: string;
  customSkyboxAccessId?: string;
  customSkyboxFormat?: CustomSkyboxFormat;
  onChange: (patch: CustomSkyboxPatch) => void;
}

export const CustomSkyboxField: React.FC<CustomSkyboxFieldProps> = ({
  token: tokenProp,
  customSkyboxUrl,
  customSkyboxAccessId,
  customSkyboxFormat,
  onChange
}) => {
  const storeToken = useAuthStore((s) => s.token);
  const token = tokenProp !== undefined ? tokenProp : storeToken;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { upload, isUploading, progress, error } = useCreatorAssetUpload(token);
  const { uploads, refresh } = useUploadedTextures(token);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const result = await upload(file, 'skybox');
    if (!result) return;
    refresh();
    onChange({
      customSkyboxUrl: result.url,
      customSkyboxAccessId: result.accessId || undefined,
      customSkyboxFormat: result.format
    });
  };

  const skyboxUploads = uploads.filter((u) => u.status === 'ready');

  return (
    <div className="pt-1.5 border-t border-studio-border/50 space-y-1.5">
      <div className="flex items-center justify-between gap-1 text-[10px] text-studio-muted">
        <span className="font-medium text-studio-text">Custom Skybox (R2)</span>
        {customSkyboxUrl && (
          <button
            type="button"
            onClick={() =>
              onChange({
                customSkyboxUrl: undefined,
                customSkyboxAccessId: undefined,
                customSkyboxFormat: undefined
              })
            }
            className="inline-flex items-center gap-0.5 text-[10px] text-studio-muted hover:text-studio-text"
          >
            <X className="w-2.5 h-2.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        data-testid="custom-skybox-file-input"
        type="file"
        accept=".exr,.hdr,.png,.jpg,.jpeg,.webp,image/x-exr,image/vnd.radiance,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleFile(file);
        }}
      />

      <button
        type="button"
        disabled={isUploading}
        onClick={() => inputRef.current?.click()}
        className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-card/80 hover:bg-studio-card border border-studio-border hover:border-studio-accent/60 text-[10px] font-medium text-studio-text transition-studio-transform duration-fast ease-studio-out disabled:opacity-60"
      >
        {isUploading ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin text-studio-accent" />
            <span>{`Uploading ${Math.round(progress * 100)}%`}</span>
          </>
        ) : (
          <>
            <Upload className="w-3 h-3 text-studio-accent" />
            <span>Upload .exr / .hdr / 360 Image</span>
          </>
        )}
      </button>

      {customSkyboxUrl && (
        <div className="px-2 py-1 rounded bg-studio-accent/12 border border-studio-accent/40 text-[9px] font-mono text-studio-accent truncate">
          {`Active (${(customSkyboxFormat ?? 'exr').toUpperCase()}): ${customSkyboxAccessId || customSkyboxUrl.split('/').pop()}`}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1 text-[9px] text-studio-danger">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      {skyboxUploads.length > 0 && (
        <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto studio-scroll">
          {skyboxUploads.slice(0, 8).map((item) => {
            const fmt = classifyUploadedFormat(item.name, item.contentType || '');
            const active = customSkyboxAccessId === item.accessId || customSkyboxUrl === item.url;
            return (
              <button
                key={item.accessId}
                type="button"
                onClick={() =>
                  onChange({
                    customSkyboxUrl: item.url,
                    customSkyboxAccessId: item.accessId,
                    customSkyboxFormat: fmt
                  })
                }
                title={`${item.name} (${fmt.toUpperCase()})`}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono border truncate max-w-[110px] ${
                  active
                    ? 'border-studio-accent bg-studio-accent/20 text-studio-accent'
                    : 'border-studio-border bg-studio-bg/70 text-studio-muted hover:text-studio-text'
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
