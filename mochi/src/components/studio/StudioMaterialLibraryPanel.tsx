// Studio material library: bundled CC0 starter presets + on-demand R2 CDN PBR catalog
// + creator's own uploaded textures (usable once they have an access id).

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Cloud, RefreshCw, X } from 'lucide-react';
import { FavoriteButton, LibraryEmpty, LibraryFilters, useLibrary } from './StudioLibraryControls';
import { useStudioCopy } from './useStudioCopy';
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
  targetName?: string;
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

export const StudioMaterialLibraryPanel: React.FC<StudioMaterialLibraryPanelProps> = ({
  token,
  targetName, activeTexture,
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
  const t = useStudioCopy();
  const library = useLibrary('materials');
  const groups: Record<string, string> = {
    all: t.libraryAll, stone: t.libraryStone, wood: t.libraryWood, metal: t.libraryMetal,
    masonry: t.libraryWall, concrete: t.libraryRoad, nature: t.libraryNature, fabric: t.libraryFabric
  };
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

  const filtered = allPresets.filter(preset => library.matches(preset.id, preset.category,
    `${preset.name} ${groups[preset.category] ?? ''}`));

  return (
    <div className="studio-library" data-testid="studio-materials">
      <div className="studio-library-header">
        <div className="flex gap-1 items-center">
          <span className="flex-1 min-w-0 truncate font-semibold" title={targetName}>
            {targetName ? `${t.libraryTarget} · ${targetName}` : t.libraryMaterials}
          </span>
          {hasSelection && !disabled && (
            <button type="button" title={t.libraryClear} aria-label={t.libraryClear}
              className="studio-library-action" onClick={() => onApply({ presetId: null, accessId: null, url: null })}>
              <X size={15} />
            </button>
          )}
          <button type="button" onClick={handleRefreshCdn} disabled={syncingCdn}
            title={t.libraryCloud} className="studio-library-action px-1">
            {syncingCdn ? <RefreshCw size={13} className="animate-spin" /> : <Cloud size={13} />}
            {cdnPresets.length ? `CDN +${cdnPresets.length}` : 'CDN'}
          </button>
        </div>
        {disabled && <p className="text-studio-muted">{t.librarySelect}</p>}
        <LibraryFilters library={library} groups={groups} count={filtered.length}>
          {(cdnPresets.length > 0 || sourceFilter !== 'all') && (
            <select value={sourceFilter} aria-label={t.librarySource}
              onChange={e => setSourceFilter(e.target.value as typeof sourceFilter)}
              className="studio-catalog-group studio-source">
              <option value="all">{t.libraryAllSources}</option>
              <option value="local">{t.libraryLocal}</option>
              <option value="cdn">{t.libraryCloud}</option>
            </select>
          )}
        </LibraryFilters>
      </div>
      {!filtered.length && <LibraryEmpty reset={() => { library.reset(); setSourceFilter('all'); }} />}
      <div className="studio-library-results studio-materials" data-list={library.list}>
        {filtered.map(preset => {
          const selected = activeTexture === preset.id;
          const previewSrc = preset.thumb ?? resolveMaterialUrl(preset.maps.color, assetBase);
          return (
            <div key={preset.id} className="studio-library-item" data-active={selected}>
              <button type="button" disabled={disabled} aria-pressed={selected}
                aria-label={preset.name} data-testid={`studio-material-${preset.id}`}
                onClick={() => onApply({ presetId: preset.id, accessId: null, url: null })}
                title={`${preset.name} (${groups[preset.category] ?? preset.category}${preset.remote ? ' - CDN' : ''})`}
                className={`studio-swatch ${disabled ? 'opacity-60 cursor-not-allowed' : ''} ${selected ? 'ring-1 ring-studio-accent' : ''}`}>
                <img src={previewSrc} alt={preset.name} loading="lazy" draggable={false} />
                <span className="studio-library-name">
                  <strong>{preset.name}</strong>
                  {library.list && <span>{groups[preset.category] ?? preset.category}</span>}
                </span>
                {selected && <Check size={17} className="studio-swatch-check" />}
              </button>
              <FavoriteButton library={library} id={preset.id} name={preset.name} />
            </div>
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
