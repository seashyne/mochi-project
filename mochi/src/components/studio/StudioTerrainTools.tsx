// Modern terrain sculpt inspector: duotone brush tiles, brand-consistent range
// sliders, water level control, and biome/fill presets.

import React from 'react';
import type { StudioObject } from '@/engine/studio/types';
import { terrainTarget } from '@/engine/studio/terrainTarget';
import { terrainLabel, useStudioCopy } from './useStudioCopy';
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
  layers?: StudioObject[];
  selectedId?: string;
  onSelectTerrain?: (id: string) => void;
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
  layers = [], selectedId, onSelectTerrain,
  brush, onBrushChange,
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
}) => {
  const t = useStudioCopy();
  const layer = terrainTarget(layers, selectedId ?? null);
  return (
  <div className="studio-terrain space-y-2 text-studio-text">
    <div className="p-2 rounded-[var(--studio-radius-control)] bg-studio-surface/65 border border-studio-border space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="flex gap-1 items-center font-semibold">
          <IconTerrain className="w-4 h-4" />
          {t.terrainTarget}
        </span>
        <button
          type="button" aria-pressed={isSculpting} data-testid="studio-brush-toggle"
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
          <span>{isSculpting ? t.terrainOn : t.terrainOff}</span>
        </button>
      </div>

      {layer && (
        <div className="flex gap-1 items-center">
          <select className="studio-catalog-group" aria-label={t.terrainTarget} value={layer.id}
            onChange={event => onSelectTerrain?.(event.target.value)}>
            {layers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          {layer.terrain && <span className="text-studio-muted tabular-nums">{layer.terrain.width} × {layer.terrain.depth}</span>}
        </div>
      )}
      {(!layer || isSculpting) && <p className="text-studio-muted">{isSculpting ? t.terrainHelp : t.terrainEmpty}</p>}
      <div className="studio-brush-grid grid gap-1">
        {TERRAIN_TOOLS.map((tool) => {
          const selected = brush.tool === tool;
          return (
            <button
              key={tool} data-testid={`studio-brush-${tool}`} aria-pressed={selected && isSculpting}
              type="button"
              onClick={() => {
                onBrushChange({ tool });
                if (!isSculpting) onToggleSculpting();
              }}
              className={`group py-1.5 px-1 rounded-[var(--studio-radius-control)] border flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                selected && isSculpting
                  ? 'bg-studio-accent/16 border-studio-accent/55 text-studio-text font-semibold shadow-sm'
                  : 'bg-studio-card/65 border-studio-border/45 text-studio-muted hover:text-studio-text hover:bg-studio-card'
              }`}
            >
              <span className="transition-studio-transform duration-fast ease-studio-out group-hover:scale-105">{TOOL_ICONS[tool]}</span>
              <span className="leading-tight">{terrainLabel(t, tool)}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <TerrainRange label={t.terrainRadius} value={brush.radius} min={1} max={16}
          onChange={radius => onBrushChange({ radius })} />
        {['raise', 'lower', 'cave'].includes(brush.tool) && (
          <TerrainRange label={t.terrainStrength} value={brush.strength} min={1} max={8}
            onChange={strength => onBrushChange({ strength })} />
        )}
        {onWaterLevelChange && (
          <TerrainRange label={t.terrainWaterLevel} value={waterLevel} min={0} max={10} step={0.2}
            onChange={onWaterLevelChange} />
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-studio-border/40">
        <label className="space-y-1">
          <span className={sectionLabel}>{t.terrainMaterial}</span>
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
                <option key={id} value={id}>{terrainLabel(t, id)}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="space-y-1">
          <span className={sectionLabel}>{t.terrainHeight}</span>
          <input
            type="number" min="0" max="32" step="1" value={brush.flattenHeight}
            onChange={(e) => onBrushChange({ flattenHeight: Math.max(0, Math.min(32, Math.round(Number(e.target.value)))) })}
            className={`${fieldInput} tabular-nums`}
          />
        </label>
      </div>
    </div>

    <StudioTerrainPresetsSection
      key={layer?.id} layerName={layer?.name}
      onAddTerrain={onAddTerrain}
      onAddParticle={onAddParticle}
      onCreateConstraint={onCreateConstraint}
      selectionCount={selectionCount}
      onGenerateBiome={onGenerateBiome}
      onFillMaterial={onFillMaterial}
    />
  </div>
  );
};

function TerrainRange({ label, value, min, max, step = 1, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
  const formatted = value.toFixed(step < 1 ? 1 : 0);
  return (
    <div className="grid grid-cols-[1fr_56px] gap-x-2 items-center">
      <span className={sectionLabel}>{label}</span>
      <input key={formatted} type="number" aria-label={label} min={min} max={max} step={step}
        defaultValue={formatted} className={fieldInput + ' py-0.5 tabular-nums'}
        onKeyDown={event => {
          if (event.key === 'Escape') event.currentTarget.value = formatted;
          if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
        }}
        onBlur={event => {
          const raw = event.currentTarget.valueAsNumber;
          const next = Number.isFinite(raw) ? Math.max(min, Math.min(max, Math.round(raw / step) * step)) : value;
          event.currentTarget.value = next.toFixed(step < 1 ? 1 : 0);
          if (next !== value) onChange(Number(event.currentTarget.value));
        }} />
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
        style={sliderVars(value, min, max)} onChange={e => onChange(e.target.valueAsNumber)}
        className={`studio-slider col-span-2 ${step < 1 ? 'studio-slider-info' : ''}`} />
    </div>
  );
}
