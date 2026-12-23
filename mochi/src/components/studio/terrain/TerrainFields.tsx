import React from 'react';
import { TERRAIN_MATERIAL_COLORS, TERRAIN_MATERIALS, type TerrainMaterialId, type TerrainData } from '@/engine/studio/advancedTypes';
import { terrainLabel, useStudioCopy } from '../useStudioCopy';

type Field = { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void };

export function NumberField({ label, value, min, max, step = 1, onChange }: Field) {
  const formatted = value.toFixed(step < 1 ? 1 : 0);
  return <input type="number" key={formatted} aria-label={label} min={min} max={max} step={step}
    defaultValue={formatted}
    onKeyDown={event => {
      if (event.key === 'Escape') event.currentTarget.value = formatted;
      if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur();
    }}
    onBlur={event => {
      const raw = event.currentTarget.valueAsNumber;
      const next = Number.isFinite(raw) ? Math.max(min, Math.min(max, Math.round(raw / step) * step)) : value;
      event.currentTarget.value = next.toFixed(step < 1 ? 1 : 0);
      if (next !== value) onChange(Number(event.currentTarget.value));
    }} />;
}

export function TerrainRange(field: Field) {
  const { label, min, max, value, step = 1, onChange } = field;
  return <div className="terrain-range">
    <span>{label}</span>
    <input type="range" aria-label={label} min={min} max={max} value={value} step={step} className="studio-slider"
      style={{ '--control-value': value, '--attr-min': min, '--attr-max': max } as React.CSSProperties}
      onChange={event => onChange(event.target.valueAsNumber)} />
    <NumberField {...field} />
  </div>;
}

export function Axes({ label, x, z, min, maxX, maxZ, change }: {
  label: string; x: number; z: number; min: number; maxX: number; maxZ: number;
  change: (x: number, z: number) => void;
}) {
  return <div className="terrain-row"><span>{label}</span>
    <label>X<NumberField label={label + ' X'} value={x} min={min} max={maxX} onChange={n => change(n,z)} /></label>
    <label>Z<NumberField label={label + ' Z'} value={z} min={min} max={maxZ} onChange={n => change(x,n)} /></label>
  </div>;
}

export function Materials({ value, onChange, source, onSource, data }: {
  data?: TerrainData;
  value: TerrainMaterialId; onChange: (id: TerrainMaterialId) => void;
  source?: TerrainMaterialId; onSource?: (id?: TerrainMaterialId) => void;
}) {
  const t = useStudioCopy();
  return <>
    {onSource && <label className="terrain-row">{t.terrainFrom}
      <select value={source ?? ''} onChange={e => onSource(e.target.value as TerrainMaterialId || undefined)}>
        <option value="">{t.terrainAny}</option>
        {TERRAIN_MATERIALS.map(id => <option key={id} value={id}>{terrainLabel(t, id)}</option>)}
      </select>
    </label>}
    <div className="terrain-row"><strong>{t.terrainMaterial}</strong><span>{terrainLabel(t, value)}</span></div>
    <div className="terrain-palette">
      {TERRAIN_MATERIALS.map((id,i) => <button type="button" key={id} aria-pressed={value === id}
        title={terrainLabel(t,id)} data-testid={'studio-material-' + id} onClick={() => onChange(id)}>
        <span style={{ backgroundColor: (id === 'water' ? data?.waterTint : data?.palette?.[i])
          ?? TERRAIN_MATERIAL_COLORS[id] }} />{terrainLabel(t,id)}
      </button>)}
    </div>
  </>;
}
