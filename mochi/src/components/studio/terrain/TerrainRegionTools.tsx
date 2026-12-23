import { useEffect, useRef, useState } from 'react';
import { ClipboardPaste, Copy, Move, Scissors, Trash2 } from 'lucide-react';
import { transformTerrain, deleteVoxels } from '@/engine/terrain/regions/transform';
import { fillBand } from '@/engine/terrain/regions/heightBand';
import { TerrainTransformTools, TerrainHeightBand } from './TerrainTransformTools';
import type { TerrainData } from '@/engine/terrain/types';
import type { TerrainRect } from '@/engine/terrain/brushes/options';
import { copyRegion, editRegion, type Clip } from '@/engine/terrain/regions/operations';
import { clampRect } from '@/engine/terrain/regions/bounds';
import { useStudioCopy } from '../useStudioCopy';
import type { StudioTerrainToolsProps } from '../StudioTerrainTools';
import { Axes, Materials, TerrainRange } from './TerrainFields';

export function TerrainRegionTools({ data, brush, isSculpting, onBrushChange: change, onApplyTerrain: save }:
  StudioTerrainToolsProps & { data: TerrainData }) {
  const t = useStudioCopy();
  const rect = clampRect(data, brush.region);
  const [clip, setClip] = useState<Clip | null>(null);
  const [origin, setOrigin] = useState<TerrainRect>();
  const [pasting, setPasting] = useState(false);
  const [merge, setMerge] = useState(false);
  const [height, setHeight] = useState(false);
  const [solid, setSolid]=useState(false);
  const [busy, setBusy]=useState(false);
  const current=useRef<TerrainData|null>(data);
  useEffect(()=>{current.current=data;return ()=>{current.current=null;};},[data]);
  const reset={heightOffset:0,angles:undefined,handle:undefined,yScale:1};
  const band=brush.bottom!=null || brush.top!=null;
  const set = (region: TerrainRect) => change({ region: clampRect(data, region) });
  const clear = () => save?.(band ? deleteVoxels(data,rect,brush) : editRegion(data, rect, { kind: 'delete' }));
  const copy = (cut = false) => {
    const c=copyRegion(data,rect);
    setClip(c && {...c,top:brush.top,bottom:brush.bottom});
    setOrigin(undefined);
    if (cut) clear();
  };
  const transform = async (move: boolean) => {
    const area = origin ?? rect;
    const next = move ? copyRegion(data, area) : clip;
    if (!next) return;
    const dest = brush.mode === 'transform' ? rect : clampRect(data, { ...rect, width: next.width, depth: next.depth });
    if (move) Object.assign(next,{top:brush.top,bottom:brush.bottom});
    const volume=next.top!=null || next.bottom!=null || brush.angles?.some(Boolean) ||
      brush.heightOffset || brush.yScale && brush.yScale!==1;
    setBusy(true);
    try {
      const result=volume ? await transformTerrain(data,next,{...brush,region:dest},merge,move?area:undefined)
        : editRegion(data,dest,{kind:'paste',clip:next,turns:0,merge,clear:move?area:undefined});
      if(current.current!==data) return;
      save?.(result);
      change({ ...reset, region: dest, mode: 'select' });
    } finally {setBusy(false);}
    setOrigin(undefined);
  };
  const startMove = () => {
    setPasting(false);
    setOrigin(rect);
    change({ ...reset, mode: 'transform', region: rect });
  };
  const paste = () => {
    if (!clip) return;
    setPasting(true);
    setOrigin(undefined);
    change({ ...reset, top:clip.top,bottom:clip.bottom,mode: 'transform', region: clampRect(data, { ...rect, width: clip.width, depth: clip.depth }) });
  };
  useEffect(() => {
    if (brush.mode !== 'transform') { setPasting(false); setOrigin(undefined); }
  }, [brush.mode]);
  useEffect(() => {
    if (!isSculpting) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]') ||
        document.querySelector('dialog[open], [role="menu"]')) return;
      if (e.key === 'Escape' && brush.mode === 'transform') {
        e.preventDefault();
        e.stopImmediatePropagation();
        change({ ...reset, mode: 'select', region: origin ?? rect });
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === 'c') copy();
      else if (ctrl && k === 'x') copy(true);
      else if (ctrl && k === 'v') paste();
      else if (ctrl && k === 'a') set(clampRect(data));
      else if (ctrl && k === 'd') {
        copy();
        setPasting(true);
        change({ ...reset, mode: 'transform', region: rect });
      } else if (k === 'delete' || k === 'backspace') clear();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  // Entering Transform from the main tool grid captures the original area before a drag.
  useEffect(() => {
    if (brush.mode === 'transform' && !origin && !pasting) setOrigin(rect);
  }, [brush.mode, origin, pasting]);
  const editing = brush.mode === 'transform';
  return <div className="terrain-stack">
    <div className="terrain-row"><strong>{editing ? t.terrainBounds : t.terrainSelect}</strong>
      <button onClick={() => set(clampRect(data))}>{t.terrainAll}</button>
    </div>
    <p>{editing ? t.terrainDirection : t.terrainAreaHelp}</p>
    <Axes label={t.terrainOrigin} min={0} maxX={data.width - 1} maxZ={data.depth - 1}
      x={rect.x} z={rect.z} change={(x,z) => set({ ...rect, x, z })} />
    <Axes label={t.terrainSize} min={1} maxX={data.width - rect.x} maxZ={data.depth - rect.z}
      x={rect.width} z={rect.depth} change={(width,depth) => set({ ...rect, width, depth })} />
    {!editing && <TerrainHeightBand brush={brush} onBrushChange={change}/>}
    {editing ? <>
      <TerrainTransformTools brush={brush} onBrushChange={change}/>
      <label><input type="checkbox" checked={merge} onChange={e => setMerge(e.target.checked)} />{t.terrainMerge}</label>
      <div className="terrain-row">
        <button onClick={() => change({ ...reset, mode: 'select', region: origin ?? rect })}>{t.terrainCancel}</button>
        <button className="terrain-primary" data-testid="studio-transform-apply" disabled={busy} onClick={() => transform(Boolean(origin))}>
          {origin ? t.terrainApply : t.terrainPaste}
        </button>
      </div>
    </> : brush.mode === 'fill' ? <>
      {band && <label><input type="checkbox" checked={solid} onChange={e=>setSolid(e.target.checked)}/>{t.terrainSolid}</label>}
      <label><input type="checkbox" checked={height} onChange={e => setHeight(e.target.checked)} />{t.terrainHeightSet}</label>
      {height && <TerrainRange label={t.terrainHeight} value={Math.max(1,brush.flattenHeight)} min={1} max={32}
        onChange={flattenHeight => change({ flattenHeight })} />}
      <Materials data={data} value={brush.material} source={brush.source} onSource={source => change({ source })}
        onChange={material => change({ material })} />
      <button className="terrain-primary" data-testid="studio-region-fill" onClick={() => save?.(band && solid ? fillBand(data,brush) : editRegion(data, rect, {
        kind: 'fill', source: brush.source, material: brush.material, height: height ? Math.max(1,brush.flattenHeight) : undefined
      }))}>{t.terrainApply} · {rect.width} × {rect.depth}</button>
    </> : <>
      <div className="terrain-segments">
        <button onClick={() => copy()} title="Ctrl+C"><Copy />{t.terrainCopy}</button>
        <button onClick={() => copy(true)} title="Ctrl+X"><Scissors />{t.terrainCut}</button>
        <button disabled={!clip} onClick={paste} title="Ctrl+V"><ClipboardPaste />{t.terrainPaste}</button>
      </div>
      <div className="terrain-row">
        <button onClick={startMove}><Move />{t.terrainMove}</button>
        <button onClick={clear}><Trash2 />{t.terrainDelete}</button>
      </div>
    </>}
  </div>;
}
