import { useState } from 'react';
import { TERRAIN_BIOMES } from '@/engine/studio/terrainBiomesAndWater';
import { TERRAIN_MATERIALS, type TerrainData, type TerrainBiomeId } from '@/engine/studio/advancedTypes';
import { MATERIAL_PRESETS } from '@/engine/materials/materialPresets';
import { terrainTextures } from '@/engine/studio/terrainTexture';
import { defaultPalette } from '@/engine/studio/terrainVolume';
import { editTide } from '@/engine/studio/terrainLayers';
import { normalizeTerrainStreaming } from '@/engine/studio/terrainStreamingTypes';
import { terrainLabel, useStudioCopy } from '../useStudioCopy';
import type { StudioTerrainToolsProps } from '../StudioTerrainTools';
import { TerrainRange } from './TerrainFields';

type Props = StudioTerrainToolsProps & { data: TerrainData };

export function TerrainSurfaceTools({data,onApplyTerrain}:Props) {
  const t=useStudioCopy();
  const set=(patch:Partial<TerrainData>)=>onApplyTerrain?.({...data,...patch});
  const config=normalizeTerrainStreaming(data.streaming);
  const stream=(patch:Partial<typeof config>)=>set({streaming:{...config,...patch}});
  const [textureSlot,choose]=useState(0);
  const textures=data.textures ?? terrainTextures;
  const colors=data.palette ?? defaultPalette();
  return <details open={config.enabled || undefined}>
    <summary>{t.terrainSurface} · {data.smooth?t.terrainCurved:t.terrainBox}</summary>
    <div className="terrain-stack">
      <label><input type="checkbox" data-testid="studio-smooth-surface" checked={!!data.smooth}
        onChange={e=>set({smooth:e.target.checked || undefined})}/>{t.terrainCurved}</label>
      <strong>{t.terrainPalette}</strong>
      <div className="terrain-palette">{TERRAIN_MATERIALS.map((id,i)=>
        id!=='water' && <label key={id} title={terrainLabel(t,id)}>
          <input type="color" aria-label={terrainLabel(t,id)} value={colors[i]}
            onChange={e=>set({palette:colors.map((hex,j)=>i===j?e.target.value:hex)})}/>
          <span>{terrainLabel(t,id)}</span>
        </label>)}</div>
      <div className="terrain-row">
        <select aria-label={t.terrainMaterial} value={textureSlot} onChange={e=>choose(Number(e.target.value))}>
          {TERRAIN_MATERIALS.map((id,i)=>id!=='water' && <option key={id} value={i}>{terrainLabel(t,id)}</option>)}
        </select>
        <select aria-label="PBR" data-testid="studio-ground-texture" value={textures[textureSlot]}
          onChange={e=>set({textures:textures.map((id,i)=>i===textureSlot ? e.target.value : id)})}>
          <option value="">{t.terrainNone}</option>
          {MATERIAL_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <button onClick={()=>set({palette:undefined,textures:undefined})}>{t.terrainRestore}</button>
      <label><input type="checkbox" data-testid="studio-terrain-stream" checked={config.enabled}
        onChange={e=>stream({enabled:e.target.checked})}/>{t.terrainInfinite}</label>
      {config.enabled && <>
        <p>{t.terrainStreamInfo}</p>
        <select value={config.biome} aria-label={t.terrainGenerate} onChange={e=>stream({biome:e.target.value as TerrainBiomeId})}>
          {TERRAIN_BIOMES.map(({id})=><option key={id} value={id}>{terrainLabel(t,id)}</option>)}
        </select>
        <TerrainRange label={t.terrainStreamSize} min={1} max={5} value={config.loadRadius}
          onChange={r=>stream({loadRadius:r,maxActiveChunks:(2*r+1)**2})}/>
        <TerrainRange label={t.terrainSeed} min={1} max={999999} value={config.seed} onChange={seed=>stream({seed})}/>
      </>}
    </div>
  </details>;
}

export function TerrainSeaTools({brush,data,onApplyTerrain:save}:Props) {
  const t=useStudioCopy();
  const [level,setLevel]=useState(data.waterLevel || 3);
  const r=brush.region;
  return <div className="terrain-stack">
    <strong>{t.terrainTide}{r?' · '+r.width+' × '+r.depth:''}</strong>
    <p>{t.terrainAreaHelp}</p>
    <TerrainRange label={t.terrainWaterLevel} min={0} max={32} step={.1} value={level} onChange={setLevel}/>
    <div className="terrain-row">
      <button className="terrain-primary" data-testid="studio-sea-fill" disabled={!r}
        onClick={()=>save?.(editTide(data,r,level))}>{t.terrainApply}</button>
      <button disabled={!r} onClick={()=>save?.(editTide(data,r,0))}>{t.terrainDrain}</button>
      <button disabled={!r} onClick={()=>save?.(editTide(data,r))}>{t.terrainInherit}</button>
    </div>
    <details><summary>{t.terrainWaterLook}</summary>
      <div className="terrain-stack">
        <label>{t.terrainColor}<input type="color" value={data.waterTint ?? '#ffffff'}
          onChange={e=>save?.({...data,waterTint:e.target.value})}/></label>
        {([['waterWaveHeight',t.terrainWaveAmp,.1,1],['waterWaveSpeed',t.terrainWaveRate,2.2,8],
          ['waterOpacity',t.terrainOpacity,.7,1],['waterGloss',t.terrainGloss,.9,1]] as const).map(([id,label,initial,max])=>
          <TerrainRange key={id} label={label} value={data[id] ?? initial} min={id==='waterOpacity'?.1:0}
            max={max} step={.1} onChange={v=>save?.({...data,[id]:v})}/>)}
      </div>
    </details>
  </div>;
}
