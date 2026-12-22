import { useCallback, useEffect, useMemo, useState } from 'react';
import type { StudioDocumentApi } from '@/components/studio/useStudioDocument';
import { terrainTarget } from '@/engine/studio/terrainTarget';
import { DEFAULT_TERRAIN_BRUSH, type TerrainBrush, type TerrainData } from '@/engine/studio/advancedTypes';

export function useStudioTerrainBrush({ objects, selectedId, updateObject }: StudioDocumentApi) {
  const [brush, setBrush] = useState<TerrainBrush>(DEFAULT_TERRAIN_BRUSH);
  const [isSculpting, setIsSculpting] = useState(false);
  const targetId = isSculpting ? terrainTarget(objects, selectedId)?.id : undefined;
  const activeBrush = useMemo(() => targetId ? { ...brush, targetId } : null, [brush, targetId]);

  useEffect(() => {
    if (isSculpting && !targetId) setIsSculpting(false);
  }, [isSculpting, targetId]);

  const handleBrushChange = useCallback((patch: Partial<TerrainBrush>) => {
    setBrush(prev => ({ ...prev, ...patch }));
  }, []);
  const handleTerrainEdit = useCallback((id: string, terrain: TerrainData) => {
    updateObject(id, { terrain }, { mergeKey: `terrain:${id}` });
  }, [updateObject]);
  const onBrushKey = useCallback((key: '[' | ']' | 'Escape') => {
    if (key === 'Escape') setIsSculpting(false);
    else setBrush(prev => ({ ...prev, radius: Math.max(1, Math.min(16, prev.radius + (key === '[' ? -1 : 1))) }));
  }, []);

  return { brush, activeBrush, isSculpting, setIsSculpting, handleBrushChange, handleTerrainEdit,
    onBrushKey: isSculpting ? onBrushKey : undefined };
}
