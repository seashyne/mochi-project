// Studio material library: bundled CC0 starter presets + on-demand R2 CDN PBR catalog
// + creator's own uploaded textures (usable once they have an access id).

import React, { useEffect, useMemo, useState } from 'react';
import { Cloud, Layers, RefreshCw, Search, X } from 'lucide-react';
import { MATERIAL_PRESETS, resolveMaterialUrl, type MaterialPreset } from '../../engine/materials/materialPresets';
import {
  loadCachedCdnMaterials,
  loadCdnMaterialCatalog,
  type CdnMaterialPreset
} from '../../engine/materials/cdnMaterialCatalog';
import { resolveAssetBase } from '../../config/assets';
import type { UploadedTexture } from './assets/useUploadedTextures';
import {
  CustomPbrMaterialSection,
  type ActivePbrMaps,
  type MaterialSelection
} from './CustomPbrMaterialSection';

export type { ActivePbrMaps, MaterialSelection };

export interface StudioMaterialLibraryPanelProps {
  token?: string | null;
  activeTexture?: string | null;
  activeAccessId?: string | null;
  activePbr?: ActivePbrMaps;
  uploads?: UploadedTexture[];
  hiddenPrivateCount?: number;
  disabled?: boolean;
  onApply: (selection: MaterialSelection) => void;
  onRefreshUploads?: () => void;
}

type LibraryEntry = MaterialPreset & { thumb?: string; remote?: boolean };

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'stone', label: 'Stone' },
  { id: 'wood', label: 'Wood' },
  { id: 'metal', label: 'Metal' },
  { id: 'masonry', label: 'Wall' },
  { id: 'concrete', label: 'Road' },
  { id: 'nature', label: 'Nature' },
  { id: 'fabric', label: 'Fabric' }
] as const;

export const StudioMaterialLibraryPanel: React.FC<StudioMaterialLibraryPanelProps> = ({
  token,
  activeTexture,
  activeAccessId,
  activePbr,
  uploads = [],
  hiddenPrivateCount = 0,
  disabled = false,
  onApply,
  onRefreshUploads
}) => {
  const assetBase = resolveAssetBase();
  const hasSelection = Boolean(
    activeTexture || activeAccessId || activePbr?.normalUrl || activePbr?.roughnessUrl || activePbr?.metalnessUrl || activePbr?.aoUrl
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'cdn'>('all');
  const [cdnPresets, setCdnPresets] = useState<CdnMaterialPreset[]>(() => loadCachedCdnMaterials());
  const [syncingCdn, setSyncingCdn] = useState(false);

  useEffect(() => {
    let active = true;
    setSyncingCdn(true);
    void loadCdnMaterialCatalog()
      .then((items) => {
        if (active && items.length > 0) setCdnPresets(items);
      })
      .finally(() => {
        if (active) setSyncingCdn(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshCdn = () => {
    if (syncingCdn) return;
    setSyncingCdn(true);
    void loadCdnMaterialCatalog({ forceRefresh: true })
      .then((items) => setCdnPresets(items))
      .finally(() => setSyncingCdn(false));
  };

  const allPresets = useMemo<LibraryEntry[]>(() => {
    if (sourceFilter === 'local') return MATERIAL_PRESETS;
    if (sourceFilter === 'cdn') return cdnPresets;
    return [...MATERIAL_PRESETS, ...cdnPresets];
  }, [cdnPresets, sourceFilter]);

  const filteredPresets = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allPresets.filter((preset) => {
      if (category !== 'all' && preset.category !== category) return false;
      if (!needle) return true;
      return (
        preset.name.toLowerCase().includes(needle) ||
        preset.id.toLowerCase().includes(needle) ||
        preset.category.toLowerCase().includes(needle)
      );
    });
  }, [allPresets, query, category]);

  return (
    <div className={`p-3 rounded-xl bg-studio-panel border border-studio-border space-y-2.5 ${
      disabled ? 'opacity-60' : ''
    }`}>
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Layers className="w-4 h-4 text-studio-accent shrink-0" />
          <h3 className="text-xs font-bold text-studio-text">Materials</h3>
          <span className="text-[10px] font-mono text-studio-muted">
            {filteredPresets.length === allPresets.length
              ? allPresets.length
              : `${filteredPresets.length}/${allPresets.length}`}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleRefreshCdn}
            disabled={syncingCdn}
            title={cdnPresets.length > 0 ? `CDN synced (${cdnPresets.length} online PBR)` : 'Sync online CDN catalog'}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-mono text-studio-muted hover:text-studio-text hover:bg-studio-card/60"
          >
            {syncingCdn ? (
              <RefreshCw className="w-3 h-3 animate-spin text-studio-accent" />
            ) : (
              <Cloud className={`w-3 h-3 ${cdnPresets.length > 0 ? 'text-studio-success' : 'text-studio-muted'}`} />
            )}
            <span>{cdnPresets.length > 0 ? `CDN +${cdnPresets.length}` : 'CDN'}</span>
          </button>
          {hasSelection && !disabled && (
            <button
              type="button"
              onClick={() => onApply({ presetId: null, accessId: null, url: null })}
              title="Clear texture"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-mono text-studio-muted hover:text-studio-text hover:bg-studio-card/60"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {disabled && (
        <p className="text-[10px] font-mono text-studio-muted">
          Select an object to apply a material.
        </p>
      )}

      <div className="flex items-center gap-1.5 px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-bg/80 border border-studio-border/60">
        <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search PBR materials..."
          aria-label="Search PBR materials"
          className="flex-1 min-w-0 bg-transparent text-xs text-studio-text placeholder:text-studio-muted focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear material search"
            className="text-studio-muted hover:text-studio-text"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {cdnPresets.length > 0 && (
        <div className="flex items-center gap-1">
          {(['all', 'local', 'cdn'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-2 py-0.5 rounded-[var(--studio-radius-control)] text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                sourceFilter === src
                  ? 'bg-studio-accent/20 text-studio-accent font-semibold'
                  : 'bg-studio-card/50 text-studio-muted hover:text-studio-text'
              }`}
            >
              {src === 'all' ? 'All Sources' : src === 'local' ? `Local (${MATERIAL_PRESETS.length})` : `CDN (${cdnPresets.length})`}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                active
                  ? 'bg-studio-accent/20 text-studio-accent font-semibold'
                  : 'bg-studio-card/60 text-studio-muted hover:text-studio-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {filteredPresets.map((preset) => {
          const selected = activeTexture === preset.id;
          const previewSrc = preset.thumb ?? resolveMaterialUrl(preset.maps.color, assetBase);
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onApply({ presetId: preset.id, accessId: null, url: null })}
              title={`${preset.name} (${preset.category}${preset.remote ? ' - CDN 1K' : ''})`}
              className={`relative aspect-square rounded-md overflow-hidden border transition-studio-transform duration-fast ease-studio-out group ${
                selected
                  ? 'border-studio-accent ring-1 ring-studio-accent/60'
                  : 'border-studio-border hover:border-studio-muted'
              } ${disabled ? 'cursor-not-allowed' : ''}`}
            >
              <img
                src={previewSrc}
                alt={preset.name}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-studio-transform duration-fast ease-studio-out"
              />
              {preset.remote && (
                <span className="absolute top-0.5 end-0.5 px-1 rounded bg-studio-overlay/75 text-[7px] font-mono text-studio-accent">
                  CDN
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-studio-overlay/75 text-[8px] font-medium text-studio-text truncate px-1 py-0.5">
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      <CustomPbrMaterialSection
        token={token}
        activeAccessId={activeAccessId}
        activePbr={activePbr}
        uploads={uploads}
        hiddenPrivateCount={hiddenPrivateCount}
        disabled={disabled}
        onApply={onApply}
        onRefreshUploads={onRefreshUploads}
      />

      <p className="text-[9px] font-mono text-studio-muted">
        Bundled + CDN presets are CC0 (streamed on demand from assets.tonnam.online).
      </p>
    </div>
  );
};
