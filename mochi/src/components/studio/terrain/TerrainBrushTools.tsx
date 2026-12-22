import { Box, Circle, Cylinder } from 'lucide-react';
import type { StudioTerrainToolsProps } from '../StudioTerrainTools';
import { useStudioCopy } from '../useStudioCopy';
import { Materials, TerrainRange } from './TerrainFields';

export function TerrainBrushTools({ brush, onBrushChange: change }: StudioTerrainToolsProps) {
  const t = useStudioCopy();
  const sculpt = brush.tool === 'raise' || brush.tool === 'lower';
  const flatten = brush.tool === 'flatten';
  const paint = brush.tool === 'paint';
  return <div className="terrain-stack">
    {sculpt && <div className="terrain-segments">
      <button data-testid="studio-brush-raise" aria-pressed={brush.tool === 'raise'}
        onClick={() => change({ tool: 'raise' })}>+ {t.terrainRaise}</button>
      <button data-testid="studio-brush-lower" aria-pressed={brush.tool === 'lower'}
        onClick={() => change({ tool: 'lower' })}>− {t.terrainLower}</button>
    </div>}
    {flatten && <>
      <div className="terrain-segments">
        {(['both','up','down'] as const).map((direction,i) => <button key={direction}
          aria-pressed={(brush.direction ?? 'both') === direction} onClick={() => change({ direction })}>
          {[t.terrainBoth, t.terrainRaise, t.terrainLower][i]}
        </button>)}
      </div>
      <TerrainRange label={t.terrainHeight} value={brush.flattenHeight} min={0} max={32}
        onChange={flattenHeight => change({ flattenHeight })} />
    </>}
    <div className="terrain-row"><strong>{t.terrainShape}</strong>
      <div className="terrain-segments">
        {(['sphere','box','cylinder'] as const).map((shape,i) => {
          const Icon = [Circle, Box, Cylinder][i];
          const label = [t.terrainSphere,t.terrainBox,t.terrainCylinder][i];
          return <button key={shape} title={label} aria-label={label} data-testid={'studio-shape-' + shape}
            aria-pressed={(brush.shape ?? 'sphere') === shape} onClick={() => change({ shape })}><Icon /></button>;
        })}
      </div>
    </div>
    <TerrainRange label={t.terrainRadius} value={brush.radius} min={1} max={32} onChange={radius => change({ radius })}/>
    {(sculpt || brush.tool === 'cave') &&
      <TerrainRange label={t.terrainStrength} value={brush.strength} min={1} max={8} onChange={strength => change({ strength })} />}
    {(flatten || brush.tool === 'smooth') &&
      <TerrainRange label={t.terrainStrength} value={Math.round((brush.opacity ?? 1) * 100)} min={10} max={100} step={10}
        onChange={n => change({ opacity: n / 100 })} />}
    {sculpt && <label><input type="checkbox" checked={Boolean(brush.tint)}
      onChange={event => change({ tint: event.target.checked })} />{t.terrainTint}</label>}
    {(paint || sculpt) && <Materials value={brush.material} source={brush.source}
      onSource={paint ? source => change({ source }) : undefined}
      onChange={material => change({ material, tint: true })} />}
    <p>{t.terrainHelp}<br/>{t.terrainKeys}<br/>{t.terrainWheel}</p>
  </div>;
}
