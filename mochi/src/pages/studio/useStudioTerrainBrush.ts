import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioDocumentApi } from '@/components/studio/useStudioDocument';
import { terrainTarget } from '@/engine/studio/terrainTarget';
import { DEFAULT_TERRAIN_BRUSH, type TerrainBrush, type TerrainData } from '@/engine/studio/advancedTypes';

export function useStudioTerrainBrush({ objects, selectedId, commitTerrain }: StudioDocumentApi) {
  const [brush, setBrush] = useState<TerrainBrush>(DEFAULT_TERRAIN_BRUSH);
  const [isSculpting, setIsSculpting] = useState(false);
  const layer = terrainTarget(objects, selectedId);
  const targetId = isSculpting && !layer?.terrain?.streaming?.enabled ? layer?.id : undefined;
  useEffect(() => {
    setBrush(prev => prev.region ? { ...prev, region: undefined } : prev);
  }, [layer?.id, layer?.terrain?.width, layer?.terrain?.depth]);

  useEffect(() => {
    if (isSculpting && !targetId) setIsSculpting(false);
  }, [isSculpting, targetId]);

  const handleBrushChange = useCallback((patch: Partial<TerrainBrush>) => {
    setBrush(prev => ({ ...prev, ...patch }));
  }, []);
  const stroke = useRef(0);
  const activeBrush = useMemo(() => targetId
    ? { ...brush, targetId, onPick: handleBrushChange, onStrokeStart: () => { stroke.current++; } } : null, [brush, targetId, handleBrushChange]);

  useEffect(() => {
    if (!targetId || brush.mode) return;
    let resizing = false;
    const down = (event: KeyboardEvent) => {
      if (event.code !== 'KeyB' || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]')) return;
      resizing = true;
    };
    const up = (event: KeyboardEvent) => { if (event.code === 'KeyB') resizing = false; };
    const reset = () => { resizing = false; };
    const wheel = (event: WheelEvent) => {
      if (!resizing || !(event.target instanceof HTMLCanvasElement)) return;
      event.preventDefault();
      event.stopPropagation();
      const d = -Math.sign(event.deltaY);
      setBrush(prev => {
        if (!event.shiftKey) return { ...prev, radius: Math.max(1, Math.min(32, prev.radius + d)) };
        if (prev.tool === 'smooth' || prev.tool === 'flatten') {
          return { ...prev, opacity: Math.min(1, Math.max(0.1, (prev.opacity ?? 1) + d / 10)) };
        }
        return { ...prev, strength: Math.max(1, Math.min(8, prev.strength + d)) };
      });
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', reset);
    window.addEventListener('wheel', wheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', reset);
      window.removeEventListener('wheel', wheel, true);
    };
  }, [targetId, brush.mode]);
  const handleTerrainEdit = useCallback((id: string, terrain: TerrainData) => {
    commitTerrain(id, terrain, `terrain:${id}:${stroke.current}`);
  }, [commitTerrain]);
  const onBrushKey = useCallback((key: '[' | ']' | 'Escape') => {
    if (key === 'Escape') setIsSculpting(false);
    else setBrush(prev => ({ ...prev, radius: Math.max(1, Math.min(32, prev.radius + (key === '[' ? -1 : 1))) }));
  }, []);

  return { brush, activeBrush, isSculpting, setIsSculpting, handleBrushChange, handleTerrainEdit,
    onBrushKey: isSculpting && brush.mode !== 'transform' ? onBrushKey : undefined };
}
