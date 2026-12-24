// Creator 5-map Custom PBR Material Set uploader (Color, Normal, Roughness,
// Metalness, AO via Cloudflare R2) and uploaded textures quick-apply gallery.

import React, { useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Upload, X } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCreatorAssetUpload } from './assets/useCreatorAssetUpload';
import type { UploadedTexture } from './assets/useUploadedTextures';

export interface ActivePbrMaps {
  accessId?: string | null;
  url?: string | null;
  normalAccessId?: string | null;
  normalUrl?: string | null;
  roughnessAccessId?: string | null;
  roughnessUrl?: string | null;
  metalnessAccessId?: string | null;
  metalnessUrl?: string | null;
  aoAccessId?: string | null;
  aoUrl?: string | null;
}

export interface MaterialSelection extends ActivePbrMaps {
  presetId?: string | null;
}

type PbrChannel = 'color' | 'normal' | 'roughness' | 'metalness' | 'ao';

const PBR_SLOTS: ReadonlyArray<{ key: PbrChannel; label: string }> = [
  { key: 'color', label: 'Color' },
  { key: 'normal', label: 'Normal' },
  { key: 'roughness', label: 'Rough' },
  { key: 'metalness', label: 'Metal' },
  { key: 'ao', label: 'AO' }
];

export interface CustomPbrMaterialSectionProps {
  token?: string | null;
  activeAccessId?: string | null;
  activePbr?: ActivePbrMaps;
  uploads: UploadedTexture[];
  hiddenPrivateCount: number;
  disabled: boolean;
  onApply: (selection: MaterialSelection) => void;
  onRefreshUploads?: () => void;
}

function buildChannelPatch(
  current: ActivePbrMaps,
  channel: PbrChannel,
  accessId: string | null,
  url: string | null
): MaterialSelection {
  const base: MaterialSelection = {
    presetId: null,
    accessId: current.accessId ?? null,
    url: current.url ?? null,
    normalAccessId: current.normalAccessId ?? null,
    normalUrl: current.normalUrl ?? null,
    roughnessAccessId: current.roughnessAccessId ?? null,
    roughnessUrl: current.roughnessUrl ?? null,
    metalnessAccessId: current.metalnessAccessId ?? null,
    metalnessUrl: current.metalnessUrl ?? null,
    aoAccessId: current.aoAccessId ?? null,
    aoUrl: current.aoUrl ?? null
  };
  if (channel === 'color') { base.accessId = accessId; base.url = url; }
  else if (channel === 'normal') { base.normalAccessId = accessId; base.normalUrl = url; }
  else if (channel === 'roughness') { base.roughnessAccessId = accessId; base.roughnessUrl = url; }
  else if (channel === 'metalness') { base.metalnessAccessId = accessId; base.metalnessUrl = url; }
  else { base.aoAccessId = accessId; base.aoUrl = url; }
  return base;
}

function slotActiveUrl(pbr: ActivePbrMaps, channel: PbrChannel): string | null | undefined {
  if (channel === 'color') return pbr.url;
  if (channel === 'normal') return pbr.normalUrl;
  if (channel === 'roughness') return pbr.roughnessUrl;
  if (channel === 'metalness') return pbr.metalnessUrl;
  return pbr.aoUrl;
}

export const CustomPbrMaterialSection: React.FC<CustomPbrMaterialSectionProps> = ({
  token: tokenProp,
  activeAccessId,
  activePbr = {},
  uploads,
  hiddenPrivateCount,
  disabled,
  onApply,
  onRefreshUploads
}) => {
  const storeToken = useAuthStore((s) => s.token);
  const token = tokenProp !== undefined ? tokenProp : storeToken;
  const { upload, isUploading, progress, error } = useCreatorAssetUpload(token);
  const [busySlot, setBusySlot] = useState<PbrChannel | null>(null);
  const refs = useRef<Partial<Record<PbrChannel, HTMLInputElement | null>>>({});

  const mergedPbr: ActivePbrMaps = {
    ...activePbr,
    accessId: activePbr.accessId ?? activeAccessId ?? null
  };

  const handleUploadSlot = async (channel: PbrChannel, file: File | undefined) => {
    if (!file) return;
    setBusySlot(channel);
    try {
      const result = await upload(file, 'pbr');
      if (!result) return;
      onRefreshUploads?.();
      onApply(buildChannelPatch(mergedPbr, channel, result.accessId || null, result.url));
    } finally {
      setBusySlot(null);
    }
  };

  return (
    <div className="pt-1.5 border-t border-studio-border space-y-2">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <Upload className="w-3 h-3 text-studio-accent" />
          <span className="text-[10px] font-bold text-studio-text">Custom PBR (R2)</span>
        </div>
        {isUploading && (
          <span className="text-[9px] font-mono text-studio-accent">
            {`${Math.round(progress * 100)}%`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-5 gap-1">
        {PBR_SLOTS.map((slot) => {
          const activeUrl = slotActiveUrl(mergedPbr, slot.key);
          const slotLoading = busySlot === slot.key && isUploading;
          return (
            <div
              key={slot.key}
              data-testid={`custom-pbr-${slot.key}`}
              className="relative flex flex-col items-stretch"
            >
              <input
                ref={(el) => { refs.current[slot.key] = el; }}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleUploadSlot(slot.key, file);
                }}
              />
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={() => refs.current[slot.key]?.click()}
                title={`Upload ${slot.label} map (.png/.jpg/.webp)`}
                className={`px-1 py-1.5 rounded border text-[9px] font-mono flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out ${
                  activeUrl
                    ? 'border-studio-success bg-studio-success/12 text-studio-success'
                    : 'border-studio-border bg-studio-card/70 text-studio-muted hover:text-studio-text hover:border-studio-accent/60'
                } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                {slotLoading ? (
                  <Loader2 className="w-3 h-3 animate-spin text-studio-accent" />
                ) : activeUrl ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Upload className="w-2.5 h-2.5" />
                )}
                <span className="truncate max-w-full">{slot.label}</span>
              </button>
              {activeUrl && !disabled && (
                <button
                  type="button"
                  aria-label={`Clear ${slot.label} map`}
                  onClick={() => onApply(buildChannelPatch(mergedPbr, slot.key, null, null))}
                  className="absolute -top-1 -end-1 w-3.5 h-3.5 rounded-full bg-studio-bg border border-studio-border text-studio-muted hover:text-studio-danger flex items-center justify-center"
                >
                  <X className="w-2 h-2" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="flex items-center gap-1 text-[9px] text-studio-danger">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-studio-text">My uploads</span>
          <span className="text-[9px] font-mono text-studio-muted">{uploads.length}</span>
        </div>

        {uploads.length === 0 ? (
          <p className="text-[9px] font-mono text-studio-muted">
            Upload an image in the asset library first, or upload a PBR map above. Unuploaded files cannot be used.
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {uploads.map((item) => {
              const selected = activeAccessId === item.accessId;
              const blocked = item.status !== 'ready';
              return (
                <button
                  key={item.accessId}
                  type="button"
                  disabled={disabled || blocked}
                  onClick={() => onApply({ presetId: null, accessId: item.accessId, url: item.url })}
                  title={`${item.name} - ${item.accessId}`}
                  className={`relative aspect-square rounded-md overflow-hidden border transition-studio-transform duration-fast ease-studio-out ${
                    selected
                      ? 'border-studio-success ring-1 ring-studio-success/60'
                      : 'border-studio-border hover:border-studio-muted'
                  } ${blocked ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                  <img src={item.url} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-studio-overlay/60 text-[8px] font-mono text-studio-text truncate px-0.5">
                    {item.accessId.slice(-6)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {hiddenPrivateCount > 0 && (
          <p className="text-[9px] font-mono text-studio-warning/80">
            {hiddenPrivateCount} private upload(s) hidden. Set visibility to Unlisted or Public to
            use them in a scene.
          </p>
        )}
      </div>
    </div>
  );
};
