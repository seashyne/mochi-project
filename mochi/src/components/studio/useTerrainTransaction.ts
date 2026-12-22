import { useCallback } from 'react';
import type { TerrainData } from '@/engine/studio/advancedTypes';
import type { StudioObject } from '@/engine/studio/types';
import type { StudioScene } from '@/engine/studio/studioScene';
import { sampleTerrainWorld } from '@/engine/studio/terrainWaterAndPhysics';
import { isEditableTerrain } from '@/engine/studio/terrainTarget';
import type { StudioPatchHistoryApi } from './useStudioPatchHistory';
import { createStudioObjectInstance } from './studioObjectFactory';

/** Commit the layer and any buried spawn pads as one reversible edit. */
export function useTerrainTransaction(commit: StudioPatchHistoryApi['commit'], scene: StudioScene,
  nextId: (type: 'terrain') => string, select: (ids: string[]) => void, dirty: (flag: boolean) => void) {
  return useCallback((target: string | undefined, terrain: TerrainData, mergeKey?: string) => {
    const id = target ?? nextId('terrain');
    const pads: StudioObject[] = [];
    let layer: StudioObject | undefined;
    commit(prev => {
      const current = prev.find(item => item.id === target);
      if (target && (!current || !isEditableTerrain(current))) return prev;
      const next = current ? { ...current, terrain } : createStudioObjectInstance('terrain', id, prev.length + 1, {
        name: 'Terrain', position: { x: 0, y: 0, z: 0 }, terrain
      });
      layer = next;
      const objects = prev.map(item => {
        if (item.id === id) return next;
        if (item.type !== 'spawn' || item.locked || item.visible === false ||
          (item.serviceId ?? 'workspace') !== 'workspace') return item;
        const sample = sampleTerrainWorld(next, item.position.x, item.position.z);
        if (!sample.inBounds || item.position.y >= sample.groundY) return item;
        const pad = { ...item, position: { ...item.position, y: sample.groundY + 0.1 } };
        pads.push(pad);
        return pad;
      });
      if (!current) objects.push(next);
      return objects;
    }, { mergeKey });
    if (!layer) return;
    if (target) scene.updateObject(id, { terrain });
    else {
      scene.addObject(layer);
      select([id]);
    }
    for (const pad of pads) scene.updateObject(pad.id, { position: pad.position });
    dirty(true);
  }, [commit, scene, nextId, select, dirty]);
}
