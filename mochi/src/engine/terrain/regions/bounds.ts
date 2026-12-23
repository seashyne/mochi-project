import type { TerrainData } from '../types';
import type { TerrainRect } from '../brushes/options';

/** Limit the selection to whole cells and keep at least one cell on each axis. */
export function clampRect(data: Pick<TerrainData, 'width' | 'depth'>, rect?: TerrainRect): TerrainRect {
  const x = Math.min(data.width - 1, Math.max(0, Math.round(rect?.x ?? 0)));
  const z = Math.min(data.depth - 1, Math.max(0, Math.round(rect?.z ?? 0)));
  return { x, z, width: Math.min(data.width - x, Math.max(1, Math.round(rect?.width ?? data.width))),
    depth: Math.min(data.depth - z, Math.max(1, Math.round(rect?.depth ?? data.depth))) };
}
