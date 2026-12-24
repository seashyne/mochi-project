// Biome presets and local raster import use the same layer replacement transaction.
import { useEffect, useRef, useState } from 'react';
import { Dices, ImageUp, MountainSnow, Plus, Trash2 } from 'lucide-react';
import { TERRAIN_BIOMES, generateTerrainBiome } from '@/engine/terrain/generation/biomes';
import { readTerrainImage, terrainFromPixels } from '@/engine/terrain/generation/heightmap';
import { blendTerrain } from '@/engine/terrain/generation/blend';
import { isVolume, volumeMeshAsync } from '@/engine/terrain/meshing/volume';
import { carveTunnels } from '@/engine/terrain/generation/tunnels';
import { TerrainPreview } from './terrain/TerrainPreview';
import { editRegion, replaceRegion } from '@/engine/terrain/regions/operations';
import { clampRect } from '@/engine/terrain/regions/bounds';
import type { TerrainBiomeId, TerrainData } from '@/engine/terrain/types';
import type { StudioObject } from '@/engine/studio/types';
import { terrainLabel, useStudioCopy } from './useStudioCopy';
import { Landscape } from './terrain/TerrainArtwork';
import { Axes, Materials, NumberField, TerrainRange } from './terrain/TerrainFields';
import type { StudioTerrainToolsProps } from './StudioTerrainTools';

export function StudioTerrainPresetsSection({ layer, onApplyTerrain, onAddTerrain, onGenerateBiome, brush, onBrushChange }:
  StudioTerrainToolsProps & { layer?: StudioObject }) {
  const t = useStudioCopy();
  const data = layer?.terrain;
  const [biome, setBiome] = useState<TerrainBiomeId>('island');
  const [width, setWidth] = useState(data?.width ?? 40);
  const [depth, setDepth] = useState(data?.depth ?? 40);
  const [cell, setCell] = useState(data?.cellSize ?? 2);
  const [seed, setSeed] = useState(0);
  const [peak, setPeak] = useState(12);
  const [importing, setImport] = useState(false);
  const [heightmap, setHeight] = useState<File>();
  const [colors, setColors] = useState<File>();
  const [error, setError] = useState(false);
  const [curved,setCurved] = useState(data ? !!data.smooth : true);
  const [tunnels,setTunnels] = useState(false);
  const [busy, setBusy] = useState(false);
  const [second, setSecond] = useState<TerrainBiomeId | ''>('');
  const [band, setBand] = useState(8);
  const [within, setWithin] = useState(true);
  const area = data && brush.region && within ? clampRect(data, brush.region) : undefined;
  const w = area?.width ?? width, d = area?.depth ?? depth;
  const unit = area && data ? data.cellSize : cell;
  const [pending, setPending] = useState<{ next: TerrainData; clear: boolean }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => { if (pending) dialog.current?.showModal(); }, [pending]);
  useEffect(() => {
    setWidth(data?.width ?? 40);
    setDepth(data?.depth ?? 40);
    setCell(data?.cellSize ?? 2);
  }, [data?.width, data?.depth, data?.cellSize]);

  async function request(action: 'generate' | 'import' | 'clear') {
    setError(false);
    setBusy(true);
    try {
      const clear = action === 'clear';
      let next: TerrainData;
      if (clear && data) {
        next = { ...editRegion(data, clampRect(data), { kind: 'delete' }), waterLevel: 0 };
      } else if (action === 'import' && heightmap) {
        const x = Math.max(2,w), z = Math.max(2,d);
        const map = await readTerrainImage(heightmap, x, z);
        const rgb = colors && await readTerrainImage(colors, x, z);
        next = await terrainFromPixels(x, z, unit, peak, brush.material, map, rgb, data?.voxelHeight);
      } else {
        const make = (id: TerrainBiomeId) => generateTerrainBiome(id, w, d, unit, data?.voxelHeight, seed);
        next = make(biome);
        if (second) next = await blendTerrain(next, make(second), band, seed);
        if (tunnels) next = carveTunnels(next,seed);
      }
      if (!active.current) return;
      if (area && data && !clear) next = replaceRegion(data, area, next);
      if(!area && !clear) next = { ...next, smooth: (data ? data.smooth : curved) || undefined,
        palette:data?.palette, textures:data?.textures, waterTint:data?.waterTint, waterGloss:data?.waterGloss,
        waterWaveHeight:data?.waterWaveHeight, waterWaveSpeed:data?.waterWaveSpeed, waterOpacity:data?.waterOpacity };
      if(!clear && isVolume(next)) await volumeMeshAsync(next);
      if(!active.current) return;
      if (layer) setPending({ next, clear });
      else if (onApplyTerrain) onApplyTerrain(next);
      else onGenerateBiome?.(biome);
    } catch {
      setError(true);
    } finally {
      if (active.current) setBusy(false);
    }
  }
  const action = importing ? t.terrainImport : t.terrainBuild;
  return <div className="terrain-stack">
    <div className="terrain-segments">
      <button aria-pressed={!importing} onClick={() => { setImport(false); setError(false); }}><MountainSnow />{t.terrainBuild}</button>
      <button data-testid="studio-heightmap-tab" aria-pressed={importing} onClick={() => setImport(true)}><ImageUp />{t.terrainImport}</button>
    </div>
    <fieldset disabled={busy} className="terrain-stack">
      {brush.region && data && <label>
        <input type="checkbox" data-testid="studio-terrain-within" checked={within} onChange={event => setWithin(event.target.checked)} />
        {t.terrainWithin} · {brush.region.width} × {brush.region.depth}
      </label>}
      {importing ? <>
        {([t.terrainMap, t.terrainColorMap]).map((label, i) =>
          <label key={label} className="terrain-file">{label}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
              setError(false);
              (i ? setColors : setHeight)(event.target.files?.[0]);
            }} />
          </label>)}
        <p>{t.terrainMapHelp}</p>
        <TerrainRange label={t.terrainPeak} value={peak} min={1} max={32} onChange={setPeak} />
        {!colors && <Materials data={data} value={brush.material} onChange={material => onBrushChange({ material })} />}
      </> : <>
        <div className="terrain-row"><strong>{t.terrainGenerate}</strong><span>{terrainLabel(t, biome)}</span></div>
        <div className="terrain-biomes">
          {TERRAIN_BIOMES.map(({ id }) =>
            <button key={id} data-testid={'studio-biome-' + id} aria-pressed={biome === id} onClick={() => { setBiome(id); if (second === id) setSecond(''); }}>
              <Landscape id={id}/><span>{terrainLabel(t,id)}</span>
            </button>)}
        </div>
        <label className="terrain-row">{t.terrainBlend}
          <select data-testid="studio-biome-mix" value={second} onChange={event => setSecond(event.target.value as TerrainBiomeId | '')}>
            <option value="">{t.terrainNone}</option>
            {TERRAIN_BIOMES.filter(b => b.id !== biome).map(({ id }) =>
              <option key={id} value={id}>{terrainLabel(t,id)}</option>)}
          </select>
        </label>
        {second && <TerrainRange label={t.terrainSoftness} value={band} min={1} max={64} onChange={setBand}/>}
      </>}
      {!area && <Axes label={t.terrainSize} min={4} maxX={64} maxZ={64} x={width} z={depth}
        change={(x,z) => { setWidth(x); setDepth(z); }} />}
      <div className="terrain-row">
        {!area && <label>{t.terrainCell}<NumberField label={t.terrainCell} min={0.5} max={16} step={0.5} value={cell} onChange={setCell}/></label>}
        {!importing && (biome !== 'flat' || second) && <>
          <label>{t.terrainSeed}<NumberField label={t.terrainSeed} min={0} max={9999} value={seed} onChange={setSeed}/></label>
          <button aria-label={t.terrainSeed} onClick={() => setSeed(Math.floor(Math.random() * 10000))}><Dices /></button>
        </>}
      </div>
      <div className="terrain-row">
        {!data && <label><input type="checkbox" checked={curved} onChange={e=>setCurved(e.target.checked)}/>{t.terrainCurved}</label>}
        {!importing && <label><input data-testid="studio-biome-caves" type="checkbox" checked={tunnels}
          onChange={e=>setTunnels(e.target.checked)}/>{t.terrainCaves}</label>}
      </div>
      {error && <p role="alert" className="text-studio-danger">{t.terrainImageError}</p>}
      <div className="terrain-actions"><button data-testid="studio-terrain-generate" className="terrain-primary" disabled={importing && !heightmap}
        onClick={() => request(importing ? 'import' : 'generate')}>{busy ? '…' : action} · {w * unit} × {d * unit}</button></div>
      {layer && <div className="terrain-row">
        <button onClick={onAddTerrain}><Plus />{t.terrainNew}</button>
        <button data-testid="studio-clear-layer" onClick={() => request('clear')} disabled={!data}><Trash2 />{t.terrainClear}</button>
      </div>}
    </fieldset>
    <dialog className="studio-dialog" ref={dialog} aria-labelledby="terrain-confirm" onClose={() => setPending(undefined)}>
      <form method="dialog" className="terrain-stack p-4">
        <strong id="terrain-confirm">{pending?.clear ? t.terrainClear + ' · ' + layer?.name : (area ? t.terrainConfirmArea : t.terrainReplace).replace('{name}', layer?.name ?? '')}</strong>
        {pending && !pending.clear && <>
          <TerrainPreview data={pending.next} />
          <span>{importing ? heightmap?.name : terrainLabel(t,biome) + (second ? ' + ' + terrainLabel(t,second) : '')} · {w} × {d}</span>
        </>}
        <div className="terrain-row"><button>{t.terrainCancel}</button>
          <button className="terrain-primary" onClick={() => {
            if (pending && onApplyTerrain) onApplyTerrain(pending.next);
            else onGenerateBiome?.(biome);
          }}>{t.terrainApply}</button></div>
      </form>
    </dialog>
  </div>;
}
