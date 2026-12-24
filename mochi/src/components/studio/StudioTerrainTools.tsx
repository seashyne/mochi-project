import { useEffect, useState } from 'react';
import { BoxSelect, Scaling, PaintBucket, Waves, PenLine, Mountain, Blend, Paintbrush,
  AlignVerticalJustifyCenter, Eraser, Droplets, MountainSnow, Layers3 } from 'lucide-react';
import type { StudioObject } from '@/engine/studio/types';
import { drainLayer } from '@/engine/terrain/regions/operations';
import { terrainTarget } from '@/engine/studio/terrain/target';
import { CONSTRAINT_KINDS, type ConstraintKind, type TerrainBiomeId, type TerrainBrush,
  type TerrainData, type TerrainMaterialId } from '@/engine/studio/advancedTypes';
import { useStudioCopy } from './useStudioCopy';
import { StudioTerrainPresetsSection } from './StudioTerrainPresetsSection';
import { TerrainBrushTools } from './terrain/TerrainBrushTools';
import { TerrainRegionTools } from './terrain/TerrainRegionTools';
import { TerrainSeaTools, TerrainSurfaceTools } from './terrain/TerrainSurfaceTools';
import { TerrainRange } from './terrain/TerrainFields';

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
  onApplyTerrain?: (data: TerrainData) => void;
  onGenerateBiome?: (biome: TerrainBiomeId) => void;
  onFillMaterial?: (material: TerrainMaterialId) => void;
}

export function StudioTerrainTools(props: StudioTerrainToolsProps) {
  const { brush, onBrushChange: change, layers = [], selectedId, onSelectTerrain, isSculpting,
    onToggleSculpting, onWaterLevelChange, waterLevel = 0 } = props;
  const t = useStudioCopy();
  const layer = terrainTarget(layers, selectedId ?? null);
  const [editing, setEdit] = useState(isSculpting || !!layer);
  useEffect(() => { if (isSculpting) setEdit(true); }, [isSculpting]);
  const selected = brush.mode ?? (['raise', 'lower'].includes(brush.tool) ? brush.draw ? 'draw' : 'sculpt' : brush.tool);
  const tools = [
    ['select', BoxSelect, t.terrainSelect], ['transform', Scaling, t.terrainTransform],
    ['fill', PaintBucket, t.terrainFlood], ['sea', Waves, t.terrainSea],
    ['draw', PenLine, t.terrainDraw], ['sculpt', Mountain, t.terrainSculpt],
    ['smooth', Blend, t.terrainSmooth], ['paint', Paintbrush, t.terrainPaint],
    ['flatten', AlignVerticalJustifyCenter, t.terrainFlatten], ['erase', Eraser, t.terrainErase],
    ['cave', MountainSnow, t.terrainCave], ['water', Droplets, t.terrainWater]
  ] as const;
  const enter = (id: typeof tools[number][0]) => {
    if (id === 'select' || id === 'transform' || id === 'fill' || id === 'sea') change({ mode: id });
    else change({ mode: undefined, ...(id==='cave' ? { planeHeight:brush.planeHeight ?? 1 } : {}), draw: id === 'draw', tool: id === 'draw' || id === 'sculpt' ? 'raise' : id,
      ...(id === 'draw' ? { tint: true } : {}) });
    if (!isSculpting) onToggleSculpting();
  };
  return <div className="studio-terrain terrain-stack text-studio-text">
    <div className="terrain-tabs">
      <button type="button" data-testid="studio-terrain-create" aria-pressed={!editing}
        onClick={() => { if (isSculpting) onToggleSculpting(); setEdit(false); }}>{t.terrainCreate}</button>
      <button type="button" data-testid="studio-terrain-edit" aria-pressed={editing}
        onClick={() => setEdit(true)}>{t.terrainEdit}</button>
    </div>
    {layer && <div className="terrain-row">
      <Layers3 size={16} />
      <select className="studio-catalog-group" value={layer.id} aria-label={t.terrainTarget}
        onChange={event => onSelectTerrain?.(event.target.value)}>
        {layers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      {layer.terrain && <span>{layer.terrain.width} × {layer.terrain.depth}</span>}
    </div>}
    {layer?.terrain && <TerrainSurfaceTools key={layer.id} data={layer.terrain} {...props}/>}
    <div hidden={editing || layer?.terrain?.streaming?.enabled}><StudioTerrainPresetsSection key={layer?.id} layer={layer} {...props} /></div>
    {editing && !layer?.terrain?.streaming?.enabled && <>
      <div className="terrain-row">
        <strong>{tools.find(([id]) => id === selected)?.[2]}</strong>
        <button type="button" data-testid="studio-brush-toggle" aria-pressed={isSculpting} onClick={onToggleSculpting}>
          <i />{isSculpting ? t.terrainOn : t.terrainOff}
        </button>
      </div>
      {!layer && <p>{t.terrainEmpty}</p>}
      <div className="studio-brush-grid grid">
        {tools.map(([id, Icon, label]) =>
          <button key={id} type="button" data-testid={'studio-brush-' + id} aria-pressed={id === selected && isSculpting}
            title={label} onClick={() => enter(id)}>
            <Icon aria-hidden="true"/><span>{label}</span>
          </button>)}
      </div>
      {brush.mode && brush.mode !== 'sea' && layer?.terrain &&
        <TerrainRegionTools key={layer.id} data={layer.terrain} {...props} />}
      {brush.mode==='sea' && layer?.terrain && <TerrainSeaTools key={layer.id} data={layer.terrain} {...props}/>}
      {!brush.mode && <TerrainBrushTools data={layer?.terrain} {...props}/>}
      {onWaterLevelChange && (!brush.mode || brush.mode === 'sea') &&
        <details open={brush.mode === 'sea' || brush.tool === 'water'}>
          <summary>{brush.mode==='sea'?t.terrainLayerSea:t.terrainSea} · {waterLevel.toFixed(1)}</summary>
          <div className="terrain-stack">
            <p>{t.terrainSeaHelp}</p>
            <TerrainRange label={t.terrainWaterLevel} min={0} max={32} step={0.1} value={waterLevel} onChange={onWaterLevelChange} />
            <button disabled={!layer?.terrain} onClick={() => {
              if (layer?.terrain && props.onApplyTerrain) props.onApplyTerrain(drainLayer(layer.terrain));
              else onWaterLevelChange(0);
            }}>{t.terrainDrain}</button>
          </div>
        </details>}
    </>}
    <details><summary>{t.terrainExtra}</summary>
      <div className="terrain-stack">
        <button onClick={props.onAddParticle}>{t.terrainParticle}</button>
        <span>{t.terrainJoints} · {props.selectionCount >= 2 ? props.selectionCount : t.terrainNeeds}</span>
        <div className="terrain-joints">
          {CONSTRAINT_KINDS.map(kind => <button key={kind} disabled={props.selectionCount < 2}
            onClick={() => props.onCreateConstraint(kind)}>{kind}</button>)}
        </div>
      </div>
    </details>
  </div>;
}
