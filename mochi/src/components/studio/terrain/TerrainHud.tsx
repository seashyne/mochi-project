import type { TerrainBrush } from '@/engine/studio/advancedTypes';
import { MountainSnow } from 'lucide-react';
import { useStudioCopy, terrainLabel } from '../useStudioCopy';

export function TerrainHud({ brush }: { brush: TerrainBrush }) {
  const t = useStudioCopy();
  const labels = { select: t.terrainSelect, transform: t.terrainTransform, fill: t.terrainFlood, sea: t.terrainSea };
  const region = brush.region;
  return <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-studio-panel/95 text-studio-text text-xs">
    <MountainSnow size={16} />
    <strong>{brush.mode ? labels[brush.mode] : terrainLabel(t, brush.tool)}</strong>
    <span className="text-studio-muted tabular-nums">{brush.mode
      ? region && brush.mode !== 'sea' ? region.width + ' × ' + region.depth : ''
      : t.terrainRadius + ' ' + brush.radius}</span>
  </div>;
}
