// Open-world multi-chunk terrain streaming controls rendered in the Terrain inspector.

import React from 'react';
import { Globe } from 'lucide-react';
import type { TerrainBiomeId, TerrainData } from '../../engine/studio/advancedTypes';
import {
  DEFAULT_TERRAIN_STREAMING,
  normalizeTerrainStreaming,
  type TerrainStreamingConfig
} from '../../engine/studio/terrainStreamingTypes';
import { TERRAIN_BIOMES } from '../../engine/studio/terrainBiomesAndWater';

export interface StudioTerrainStreamingSectionProps {
  data: TerrainData;
  onChange: (next: Partial<TerrainData>) => void;
}

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';
const inputClass =
  'w-full px-2 py-1 text-[11px] rounded-lg bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent';

export const StudioTerrainStreamingSection: React.FC<StudioTerrainStreamingSectionProps> = ({
  data,
  onChange
}) => {
  const streaming = normalizeTerrainStreaming(data.streaming ?? DEFAULT_TERRAIN_STREAMING);
  const patch = (next: Partial<TerrainStreamingConfig>) => {
    const merged = normalizeTerrainStreaming({ ...streaming, ...next });
    onChange({ streaming: merged });
  };
  const gridSpan = streaming.loadRadius * 2 + 1;
  const worldSpanMeters = gridSpan * streaming.chunkSize * data.cellSize;

  return (
    <div className="p-2.5 rounded-lg bg-studio-bg border border-studio-border space-y-2.5">
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-1.5 ${labelClass}`}>
          <Globe className="w-3 h-3 text-studio-accent" />
          <span>Open-World Streaming</span>
        </div>
        <button
          type="button"
          onClick={() => patch({ enabled: !streaming.enabled })}
          className={`px-2 py-0.5 rounded-md border text-[9px] font-mono font-bold transition-studio-transform duration-fast ease-studio-out ${
            streaming.enabled
              ? 'bg-studio-success/20 border-studio-success/50 text-studio-success'
              : 'bg-studio-card border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          {streaming.enabled ? 'ACTIVE' : 'OFF'}
        </button>
      </div>

      {streaming.enabled && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[9px] font-mono text-studio-muted bg-studio-card px-2 py-1 rounded border border-studio-border">
            <span>Grid: {gridSpan}x{gridSpan} chunks</span>
            <span>Span: {worldSpanMeters}m (LOD &gt; {streaming.lodDistance})</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 block">
              <span className={labelClass}>World Seed</span>
              <input
                type="number"
                min={1}
                max={999999}
                value={streaming.seed}
                onChange={(e) => patch({ seed: Number(e.target.value) || 1 })}
                className={inputClass}
              />
            </label>
            <label className="space-y-1 block">
              <span className={labelClass}>Stream Biome</span>
              <select
                value={streaming.biome}
                onChange={(e) => patch({ biome: e.target.value as TerrainBiomeId })}
                className={inputClass}
              >
                {TERRAIN_BIOMES.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 block">
              <span className={labelClass}>Chunk Cells ({streaming.chunkSize})</span>
              <select
                value={streaming.chunkSize}
                onChange={(e) => patch({ chunkSize: Number(e.target.value) })}
                className={inputClass}
              >
                {[12, 16, 24].map((size) => (
                  <option key={size} value={size}>{size}x{size}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className={labelClass}>Load Radius ({streaming.loadRadius})</span>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={streaming.loadRadius}
                onChange={(e) => patch({ loadRadius: Number(e.target.value) })}
                className="w-full accent-studio-accent"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="flex items-center justify-between text-[10px] font-mono text-studio-muted uppercase font-bold">
              <span>Full-Detail Radius (LOD)</span>
              <span className="text-studio-text">{streaming.lodDistance} chunks</span>
            </span>
            <input
              type="range"
              min={0}
              max={streaming.loadRadius}
              step={1}
              value={streaming.lodDistance}
              onChange={(e) => patch({ lodDistance: Number(e.target.value) })}
              className="w-full accent-studio-accent"
            />
          </label>
        </div>
      )}
    </div>
  );
};
