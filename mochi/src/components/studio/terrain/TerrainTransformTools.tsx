import { Move3d, Rotate3d, Scaling } from 'lucide-react';
import type { StudioTerrainToolsProps } from '../StudioTerrainTools';
import { useStudioCopy } from '../useStudioCopy';
import { NumberField, TerrainRange } from './TerrainFields';

type Props=Pick<StudioTerrainToolsProps,'brush'|'onBrushChange'>;
export function TerrainTransformTools({brush:b,onBrushChange:change}:Props) {
  const t=useStudioCopy();
  const a=b.angles ?? [0,0,0];
  return <>
    <div className="terrain-segments">
      {(['translate','rotate','scale'] as const).map((handle,i)=>{
        const Icon=[Move3d,Rotate3d,Scaling][i];
        return <button key={handle} data-testid={'studio-voxel-'+handle}
          aria-pressed={(b.handle ?? 'translate')===handle} onClick={()=>change({handle})}>
          <Icon/>{[t.terrainMove,t.terrainRotate,t.terrainResize][i]}
        </button>;
      })}
    </div>
    <div className="terrain-angles">
      {(['X','Y','Z'] as const).map((axis,i)=><label key={axis}>{axis}°
        <NumberField label={t.terrainRotate+' '+axis} value={a[i]} min={-180} max={180}
          onChange={n=>{const angles:[number,number,number]=[...a]; angles[i]=n; change({angles});}}/>
      </label>)}
    </div>
    <label className="terrain-row">{t.terrainAngleSnap}
      <select value={b.snapAngle ?? 15} onChange={e=>change({snapAngle:Number(e.target.value)})}>
        {[0,5,15,30,45,90].map(n=><option key={n} value={n}>{n?n+'°':t.terrainFree}</option>)}
      </select>
    </label>
    <TerrainRange label={t.terrainOffset} value={b.heightOffset ?? 0} min={-32} max={32} onChange={heightOffset=>change({heightOffset})}/>
    <TerrainRange label={t.terrainScaleY} value={b.yScale ?? 1} min={.1} max={4} step={.1} onChange={yScale=>change({yScale})}/>
  </>;
}

export function TerrainHeightBand({brush:b,onBrushChange:change}:Props) {
  const t=useStudioCopy();
  return <details open={b.bottom!=null || undefined}>
    <summary>{t.terrainUseRange} · {b.bottom ?? 0} - {b.top ?? 32}</summary>
    <TerrainRange label={t.terrainLowerY} min={0} max={(b.top ?? 32)-1} value={b.bottom ?? 0}
      onChange={bottom=>change({bottom})}/>
    <TerrainRange label={t.terrainUpperY} min={(b.bottom ?? 0)+1} max={32} value={b.top ?? 32}
      onChange={top=>change({top})}/>
    <button onClick={()=>change({top:undefined,bottom:undefined})}>{t.terrainRestore}</button>
  </details>;
}
