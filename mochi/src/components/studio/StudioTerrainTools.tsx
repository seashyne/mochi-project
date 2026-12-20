// Modern terrain sculpt inspector: duotone brush tiles, brand-consistent range
// sliders, water level control, and biome/fill presets.

import React from 'react';
import {
  ConstraintKind,
  TERRAIN_MATERIAL_COLORS,
  TERRAIN_MATERIALS,
  TERRAIN_TOOLS,
  TerrainBiomeId,
  TerrainBrush,
  TerrainMaterialId,
  TerrainTool
} from '../../engine/studio/advancedTypes';
import {
  IconBrushCave,
  IconBrushErase,
  IconBrushFlatten,
  IconBrushLower,
  IconBrushPaint,
  IconBrushRaise,
  IconBrushSmooth,
  IconBrushWater,
  IconTerrain
} from './icons';
import { StudioTerrainPresetsSection } from './StudioTerrainPresetsSection';

export interface StudioTerrainToolsProps {
  brush: TerrainBrush;
  onBrushChange: (patch: Partial<TerrainBrush>) => void;
  isSculpting: boolean;
  onToggleSculpting: () => void;
  onAddTerrain: () => void;
  onAddParticle: () => void;
  onCreateConstraint: (kind: ConstraintKind) => void;
  selectionCount: number;
  waterLevel?: number;
  onWaterLevelChange?: (level: number) => void;
  onGenerateBiome?: (biome: TerrainBiomeId) => void;
  onFillMaterial?: (material: TerrainMaterialId) => void;
}

const TOOL_LABELS: Record<TerrainTool, string> = {
  raise: 'Raise',
  lower: 'Lower',
  smooth: 'Smooth',
  flatten: 'Flatten',
  paint: 'Paint',
  erase: 'Erase',
  cave: 'Cave',
  water: 'Water'
};

const bSz = 'w-[18px] h-[18px]';
const TOOL_ICONS: Record<TerrainTool, React.ReactNode> = {
  raise: <IconBrushRaise className={bSz} />,
  lower: <IconBrushLower className={bSz} />,
  smooth: <IconBrushSmooth className={bSz} />,
  flatten: <IconBrushFlatten className={bSz} />,
  paint: <IconBrushPaint className={bSz} />,
  erase: <IconBrushErase className={bSz} />,
  cave: <IconBrushCave className={bSz} />,
  water: <IconBrushWater className={bSz} />
};

const sliderVars = (value: number, min: number, max: number): React.CSSProperties =>
  ({ '--control-value': value, '--attr-min': min, '--attr-max': max }) as React.CSSProperties;

const sectionLabel = 'text-[11px] font-semibold text-studio-muted tracking-tight';
const fieldInput =
  'w-full px-2 py-1.5 text-xs rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border/70 text-studio-text focus:outline-none focus:border-studio-accent transition-studio-transform duration-fast ease-studio-out';

export const StudioTerrainTools: React.FC<StudioTerrainToolsProps> = ({
  brush,
  onBrushChange,
  isSculpting,
  onToggleSculpting,
  onAddTerrain,
  onAddParticle,
  onCreateConstraint,
  selectionCount,
  waterLevel = 0,
  onWaterLevelChange,
  onGenerateBiome,
  onFillMaterial
}) => (
  <div className="space-y-3 text-studio-text">
    <div className="p-3 rounded-xl bg-studio-surface/65 border border-studio-border/50 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IconTerrain className="w-4 h-4" />
          <span className="text-xs font-semibold text-studio-text truncate">Terrain &amp; Physics</span>
        </div>
        <button
          type="button"
          onClick={onToggleSculpting}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-studio-transform duration-fast ease-studio-out shrink-0 ${
            isSculpting
              ? 'bg-studio-success/18 border-studio-success/55 text-studio-success shadow-sm'
              : 'bg-studio-card/80 border-studio-border/70 text-studio-muted hover:text-studio-text'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${isSculpting ? 'bg-studio-success' : 'bg-studio-muted/60'}`}
          />
          <span>{isSculpting ? 'Brush ON' : 'Brush OFF'}</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {TERRAIN_TOOLS.map((tool) => {
          const selected = brush.tool === tool;
          return (
            <button
              key={tool}
              type="button"
              onClick={() => {
                onBrushChange({ tool });
                if (!isSculpting) onToggleSculpting();
              }}
              className={`group py-1.5 px-1 rounded-[var(--studio-radius-control)] border flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                selected
                  ? 'bg-studio-accent/16 border-studio-accent/55 text-studio-text font-semibold shadow-sm'
                  : 'bg-studio-card/65 border-studio-border/45 text-studio-muted hover:text-studio-text hover:bg-studio-card'
              }`}
            >
              <span className="transition-studio-transform duration-fast ease-studio-out group-hover:scale-105">{TOOL_ICONS[tool]}</span>
              <span className="leading-none">{TOOL_LABELS[tool]}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-2 pt-1">
        <label className="block space-y-0.5">
          <span className="flex items-center justify-between text-[11px] font-medium text-studio-muted">
            <span>Radius</span>
            <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
              {brush.radius}
            </span>
          </span>
          <input
            type="range" min="1" max="16" step="1" value={brush.radius}
            style={sliderVars(brush.radius, 1, 16)}
            onChange={(e) => onBrushChange({ radius: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>

        <label className="block space-y-0.5">
          <span className="flex items-center justify-between text-[11px] font-medium text-studio-muted">
            <span>Strength</span>
            <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
              {brush.strength}
            </span>
          </span>
          <input
            type="range" min="1" max="8" step="1" value={brush.strength}
            style={sliderVars(brush.strength, 1, 8)}
            onChange={(e) => onBrushChange({ strength: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>

        {onWaterLevelChange && (
          <label className="block space-y-0.5 pt-1 border-t border-studio-border/40">
            <span className="flex items-center justify-between text-[11px] font-medium text-studio-info">
              <span className="inline-flex items-center gap-1.5">
                <IconBrushWater className="w-3.5 h-3.5" />
                <span>Water Level</span>
              </span>
              <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-info font-semibold tabular-nums">
                {waterLevel.toFixed(1)}
              </span>
            </span>
            <input
              type="range" min="0" max="10" step="0.2" value={waterLevel}
              style={sliderVars(waterLevel, 0, 10)}
              onChange={(e) => onWaterLevelChange(Number(e.target.value))}
              className="studio-slider studio-slider-info"
            />
          </label>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-studio-border/40">
        <label className="space-y-1">
          <span className={sectionLabel}>Material</span>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full ring-1 ring-studio-border shrink-0 absolute start-2 pointer-events-none"
              style={{ backgroundColor: TERRAIN_MATERIAL_COLORS[brush.material] }}
            />
            <select
              value={brush.material}
              onChange={(e) => onBrushChange({ material: e.target.value as TerrainMaterialId })}
              className={`${fieldInput} ps-6 capitalize`}
            >
              {TERRAIN_MATERIALS.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="space-y-1">
          <span className={sectionLabel}>Flatten To</span>
          <input
            type="number" min="0" max="32" step="1" value={brush.flattenHeight}
            onChange={(e) => onBrushChange({ flattenHeight: Number(e.target.value) })}
            className={`${fieldInput} tabular-nums`}
          />
        </label>
      </div>
    </div>

    <StudioTerrainPresetsSection
      onAddTerrain={onAddTerrain}
      onAddParticle={onAddParticle}
      onCreateConstraint={onCreateConstraint}
      selectionCount={selectionCount}
      onGenerateBiome={onGenerateBiome}
      onFillMaterial={onFillMaterial}
    />
  </div>
);
