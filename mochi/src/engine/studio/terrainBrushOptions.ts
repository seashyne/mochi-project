import type { TerrainBrush, TerrainMaterialId } from './advancedTypes';

export interface TerrainRect { x: number; z: number; width: number; depth: number }

export interface TerrainBrushOptions {
  yScale?: number;
  bottom?: number;
  top?: number;
  angles?: [number, number, number];
  heightOffset?: number;
  handle?: 'translate' | 'rotate' | 'scale';
  plane?: 'off' | 'auto' | 'manual';
  planeHeight?: number;
  planePitch?: number;
  ignoreWater?: boolean;
  hitY?: number;
  snapCells?: boolean;
  snapAngle?: number;
  shape?: 'sphere' | 'box' | 'cylinder';
  direction?: 'both' | 'up' | 'down';
  tint?: boolean;
  source?: TerrainMaterialId;
  draw?: boolean;
  opacity?: number;
  region?: TerrainRect;
  mode?: 'select' | 'transform' | 'fill' | 'sea';
  onStrokeStart?: () => void;
  onPick?: (patch: Partial<TerrainBrush>) => void;
}

export function modifiedBrush(brush: TerrainBrush, event: Pick<PointerEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>): TerrainBrush {
  if (event.shiftKey) return { ...brush, tool: 'smooth', draw: false };
  if ((event.ctrlKey || event.metaKey) && ['raise', 'lower'].includes(brush.tool)) {
    return { ...brush, tool: brush.tool === 'raise' ? 'lower' : 'raise' };
  }
  return brush;
}
