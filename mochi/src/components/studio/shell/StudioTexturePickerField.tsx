// Interactive PBR texture selector exposing Local Presets, CDN Catalog, and Uploaded Textures.

import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { MATERIAL_PRESETS } from '@/engine/materials/materialPresets';
import {
  isCdnMaterialId,
  loadCachedCdnMaterials,
  loadCdnMaterialCatalog,
  resolveAnyMaterialPreset,
  type CdnMaterialPreset
} from '@/engine/materials/cdnMaterialCatalog';
import type { StudioObject } from '@/engine/studio/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useUploadedTextures } from '../assets/useUploadedTextures';

const CLEAR_CUSTOM_MAPS: Partial<StudioObject> = {
  textureAccessId: null,
  textureUrl: null,
  normalTextureAccessId: null,
  normalTextureUrl: null,
  roughnessTextureAccessId: null,
  roughnessTextureUrl: null,
  metalnessTextureAccessId: null,
  metalnessTextureUrl: null,
  aoTextureAccessId: null,
  aoTextureUrl: null
};

export interface StudioTexturePickerFieldProps {
  object: StudioObject;
  onUpdate: (updates: Partial<StudioObject>) => void;
  onOpenLibrary?: () => void;
  token?: string | null;
}

export const StudioTexturePickerField: React.FC<StudioTexturePickerFieldProps> = ({
  object,
  onUpdate,
  onOpenLibrary,
  token
}) => {
  const storeToken = useAuthStore((s) => s.token);
  const effectiveToken = token !== undefined ? token : storeToken;
  const { uploads } = useUploadedTextures(effectiveToken);
  const [cdnPresets, setCdnPresets] = useState<CdnMaterialPreset[]>(() => loadCachedCdnMaterials());

  useEffect(() => {
    let cancelled = false;
    void loadCdnMaterialCatalog().then((loaded) => {
      if (!cancelled && loaded.length > 0) setCdnPresets(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const readyUploads = useMemo(
    () => uploads.filter((u) => u.status === 'ready'),
    [uploads]
  );

  const cdnOptions = useMemo(() => {
    const list = [...cdnPresets];
    if (
      object.materialTexture &&
      isCdnMaterialId(object.materialTexture) &&
      !list.some((item) => item.id === object.materialTexture)
    ) {
      const resolved = resolveAnyMaterialPreset(object.materialTexture);
      if (resolved) {
        list.unshift({
          ...resolved,
          thumb: resolved.maps.color,
          remote: true
        });
      }
    }
    return list;
  }, [cdnPresets, object.materialTexture]);

  const matchedUpload = useMemo(
    () =>
      readyUploads.find(
        (u) =>
          (object.textureAccessId && u.accessId === object.textureAccessId) ||
          (object.textureUrl && u.url === object.textureUrl)
      ),
    [readyUploads, object.textureAccessId, object.textureUrl]
  );

  const hasUploaded = Boolean(object.textureAccessId || object.textureUrl);
  const selectValue = matchedUpload
    ? `upload:${matchedUpload.accessId}`
    : hasUploaded
      ? 'upload:__custom__'
      : object.materialTexture ?? '';

  return (
    <div className="flex items-center gap-1">
      <select
        aria-label="Part PBR Texture"
        value={selectValue}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onUpdate({ materialTexture: null, ...CLEAR_CUSTOM_MAPS });
            return;
          }
          if (val.startsWith('upload:')) {
            const accessId = val.slice('upload:'.length);
            const picked = readyUploads.find((u) => u.accessId === accessId);
            if (picked) {
              onUpdate({
                materialTexture: null,
                ...CLEAR_CUSTOM_MAPS,
                textureAccessId: picked.accessId,
                textureUrl: picked.url
              });
            }
            return;
          }
          onUpdate({ materialTexture: val, ...CLEAR_CUSTOM_MAPS });
        }}
        className="studio-control flex-1 min-w-0 bg-studio-bg border border-studio-border text-xs text-studio-text focus:outline-none focus:border-studio-accent"
      >
        <option value="">None</option>

        <optgroup label="Uploaded Textures">
          {selectValue === 'upload:__custom__' && (
            <option value="upload:__custom__">Custom uploaded texture</option>
          )}
          {readyUploads.length > 0 ? (
            readyUploads.map((item) => (
              <option key={item.accessId} value={`upload:${item.accessId}`}>
                {item.name}
              </option>
            ))
          ) : (
            selectValue !== 'upload:__custom__' && (
              <option value="__no_uploads__" disabled>
                No uploaded textures
              </option>
            )
          )}
        </optgroup>

        <optgroup label="Local Presets">
          {MATERIAL_PRESETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </optgroup>

        <optgroup label="CDN Catalog">
          {cdnOptions.length > 0 ? (
            cdnOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))
          ) : (
            <option value="__no_cdn__" disabled>
              No CDN textures cached
            </option>
          )}
        </optgroup>
      </select>

      {(object.materialTexture || hasUploaded) && (
        <button
          type="button"
          title="Clear texture"
          onClick={() => onUpdate({ materialTexture: null, ...CLEAR_CUSTOM_MAPS })}
          className="p-1 rounded bg-studio-card hover:bg-studio-danger/20 text-studio-muted hover:text-studio-danger border border-studio-border shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      )}
      {onOpenLibrary && (
        <button
          type="button"
          title="Open Material & Texture Library"
          onClick={onOpenLibrary}
          className="p-1 rounded bg-studio-card hover:bg-studio-accent/20 text-studio-muted hover:text-studio-accent border border-studio-border shrink-0"
        >
          <FolderOpen className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
