// Skybox thumbnail grid for Studio Properties: shows 7 bundled local skyboxes
// immediately offline and streams extra PureSky 1K HDRI skyboxes from R2 CDN.

import React, { useEffect, useState } from 'react';
import { Cloud, RefreshCw } from 'lucide-react';
import type { CustomSkyboxFormat, SkyboxPresetId } from '@/engine/environment/environmentTypes';
import { SKYBOX_PRESETS } from '@/engine/environment/skyboxPresets';
import {
  loadCachedCdnSkyboxes,
  loadCdnSkyboxCatalog,
  type CdnSkyboxPreset
} from '@/engine/environment/cdnSkyboxCatalog';
import { resolveAssetBase } from '@/config/assets';
import { CustomSkyboxField, type CustomSkyboxPatch } from './CustomSkyboxField';

export interface SkyboxPickerFieldProps {
  value: SkyboxPresetId;
  onChange: (value: SkyboxPresetId) => void;
  customSkyboxUrl?: string;
  customSkyboxAccessId?: string;
  customSkyboxFormat?: CustomSkyboxFormat;
  onCustomSkyboxChange?: (patch: CustomSkyboxPatch) => void;
}

export const SkyboxPickerField: React.FC<SkyboxPickerFieldProps> = ({
  value,
  onChange,
  customSkyboxUrl,
  customSkyboxAccessId,
  customSkyboxFormat,
  onCustomSkyboxChange
}) => {
  const assetBase = resolveAssetBase();
  const [cdnPresets, setCdnPresets] = useState<CdnSkyboxPreset[]>(() => loadCachedCdnSkyboxes());
  const [loading, setLoading] = useState(false);

  const syncCdn = (forceRefresh = false) => {
    setLoading(true);
    void loadCdnSkyboxCatalog({ forceRefresh }).then((items) => {
      if (items.length > 0) setCdnPresets(items);
      setLoading(false);
    });
  };

  useEffect(() => {
    let active = true;
    void loadCdnSkyboxCatalog().then((items) => {
      if (active && items.length > 0) setCdnPresets(items);
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-4 gap-1">
        {SKYBOX_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChange(preset.id)}
            title={preset.label}
            className={`relative aspect-square rounded-[3px] overflow-hidden border transition-studio-transform duration-fast ease-studio-out ${
              preset.id === value
                ? 'border-studio-accent ring-1 ring-studio-accent/50'
                : 'border-studio-border hover:border-studio-muted'
            }`}
          >
            {preset.preview ? (
              <img
                src={`${assetBase}${preset.preview}`}
                alt={preset.label}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="block w-full h-full bg-studio-card" />
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between pt-0.5 text-[10px] text-studio-muted">
        <span className="inline-flex items-center gap-1">
          <Cloud className="w-3 h-3 text-studio-accent" />
          <span>{`PureSky CDN (${cdnPresets.length})`}</span>
        </span>
        <button
          type="button"
          onClick={() => syncCdn(true)}
          disabled={loading}
          aria-label="Sync CDN Skyboxes"
          className="inline-flex items-center gap-0.5 text-[10px] text-studio-muted hover:text-studio-text disabled:opacity-50"
        >
          <RefreshCw className={`w-2.5 h-2.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      {cdnPresets.length > 0 && (
        <div className="grid grid-cols-4 gap-1 max-h-36 overflow-y-auto studio-scroll pe-0.5">
          {cdnPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.id)}
              title={`${preset.label} (CDN HDRI)`}
              className={`relative aspect-square rounded-[3px] overflow-hidden border transition-studio-transform duration-fast ease-studio-out ${
                preset.id === value
                  ? 'border-studio-accent ring-1 ring-studio-accent/50'
                  : 'border-studio-border hover:border-studio-muted'
              }`}
            >
              {preset.preview ? (
                <img
                  src={preset.preview}
                  alt={preset.label}
                  loading="lazy"
                  crossOrigin="anonymous"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="block w-full h-full bg-studio-card" />
              )}
              <span className="absolute bottom-0.5 end-0.5 px-1 rounded bg-studio-bg/85 text-[8px] font-semibold text-studio-accent leading-tight">
                CDN
              </span>
            </button>
          ))}
        </div>
      )}

      {onCustomSkyboxChange && (
        <CustomSkyboxField
          customSkyboxUrl={customSkyboxUrl}
          customSkyboxAccessId={customSkyboxAccessId}
          customSkyboxFormat={customSkyboxFormat}
          onChange={onCustomSkyboxChange}
        />
      )}
    </div>
  );
};
