import { Box, Circle, Cylinder } from 'lucide-react';
import type { TerrainData } from '@/engine/studio/advancedTypes';
import type { StudioTerrainToolsProps } from '../StudioTerrainTools';
import { useStudioCopy } from '../useStudioCopy';
import { Materials, TerrainRange } from './TerrainFields';

export function TerrainBrushTools({ brush, onBrushChange: change, data }: StudioTerrainToolsProps & { data?: TerrainData }) {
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
    {(paint || sculpt) && <Materials data={data} value={brush.material} source={brush.source}
      onSource={paint ? source => change({ source }) : undefined}
      onChange={material => change({ material, tint: true })} />}
    {brush.tool==='cave' && <>
      <TerrainRange label={t.terrainStack} min={0} max={31} value={brush.planeHeight ?? 1}
        onChange={planeHeight=>change({planeHeight})}/>
      <p>{t.terrainCarve}</p>
    </>}
    {brush.tool!=='cave' && <>
      <strong>{t.terrainPlane}</strong>
      <div className="terrain-segments">
        {(['off','auto','manual'] as const).map((plane,i)=><button key={plane} data-testid={'studio-plane-'+plane}
          aria-pressed={(brush.plane ?? 'off')===plane} onClick={()=>change({plane})}>
          {[t.terrainFree,t.terrainFollow,t.terrainFixed][i]}
        </button>)}
      </div>
      {brush.plane==='manual' && <>
        <TerrainRange label={t.terrainHeight} min={0} max={32} step={.5} value={brush.planeHeight ?? 1}
          onChange={planeHeight=>change({planeHeight})}/>
        <TerrainRange label={t.terrainSlope} min={-75} max={75} value={brush.planePitch ?? 0}
          onChange={planePitch=>change({planePitch})}/>
      </>}
      <label><input type="checkbox" checked={!!brush.ignoreWater} onChange={e=>change({ignoreWater:e.target.checked})}/>{t.terrainIgnore}</label>
    </>}
    <p>{t.terrainHelp}<br/>{t.terrainKeys}<br/>{t.terrainWheel}</p>
  </div>;
}
