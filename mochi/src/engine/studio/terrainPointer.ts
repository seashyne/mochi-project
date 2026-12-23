import type { StudioScenePointerHost } from './studioScenePointer';
import type { TerrainRect } from './terrainBrushOptions';
import { modifiedBrush } from './terrainBrushOptions';
import { TERRAIN_MATERIALS } from './advancedTypes';
import { decodeTerrainGrid } from './terrainCodec';
import { clampRect } from './terrainRegions';
import { hoverTerrainAt, sculptTerrainAt } from './studioInteraction';
import { updateTerrainBrushCursor } from './terrainWaterAndPhysics';

type Cell = { cellX: number; cellZ: number };

/** Grab anywhere inside a selection without changing its size. Outside clicks center it. */
export function dragTerrainRect(area: TerrainRect, start: Cell, cell: Cell, width: number, depth: number) {
  const inside = start.cellX >= area.x && start.cellX < area.x + area.width &&
    start.cellZ >= area.z && start.cellZ < area.z + area.depth;
  const dx = inside ? start.cellX - area.x : Math.floor(area.width / 2);
  const dz = inside ? start.cellZ - area.z : Math.floor(area.depth / 2);
  return {
    ...area, x: Math.max(0, Math.min(width - area.width, cell.cellX - dx)),
    z: Math.max(0, Math.min(depth - area.depth, cell.cellZ - dz))
  };
}

export function createTerrainPointer(host: StudioScenePointerHost) {
  let start: Cell | undefined;
  let original: TerrainRect | undefined;
  let sample = false;
  let lock: number | undefined;
  return (event: PointerEvent, down = false) => {
    const active = host.getBrush();
    if (!active) return;
    const { clientX, clientY } = event;
    const brush = { ...modifiedBrush(active, event) };
    if (down) {
      start = undefined;
      lock = undefined;
      original = undefined;
      sample = event.altKey;
      brush.onStrokeStart?.();
    }
    const camera = host.getCamera();
    const entries = host.getEntries();
    if (sample || event.altKey || brush.mode) {
      const cell = hoverTerrainAt(camera, entries, host.canvas, clientX, clientY, brush.targetId);
      const data = entries.get(brush.targetId ?? '')?.data.terrain;
      if (!cell || !data) return;
      if (sample || event.altKey) {
        const grid = decodeTerrainGrid(data);
        if (grid) {
          const i = cell.cellZ * grid.width + cell.cellX;
          brush.onPick?.({ material: TERRAIN_MATERIALS[grid.materials[i]], flattenHeight: grid.heights[i] });
        }
        return;
      }
      start ??= cell;
      original ??= clampRect(data, brush.region);
      const region = brush.mode === 'transform'
        ? dragTerrainRect(original, start, cell, data.width, data.depth)
        : {
            x: Math.min(start.cellX, cell.cellX), z: Math.min(start.cellZ, cell.cellZ),
            width: Math.abs(start.cellX - cell.cellX) + 1, depth: Math.abs(start.cellZ - cell.cellZ) + 1
          };
      brush.onPick?.({ region });
      return;
    }
    if (brush.plane==='auto') {
      lock ??= hoverTerrainAt(camera,entries,host.canvas,clientX,clientY,brush.targetId,brush)?.height;
      brush.hitY=lock;
    }
    const hit = sculptTerrainAt(camera, entries, host.canvas, clientX, clientY, brush);
    if (!hit) return;
    updateTerrainBrushCursor(host.getScene(), hit.cursor, brush);
    const previous = entries.get(hit.id)?.data.terrain;
    if (previous?.heights === hit.terrain.heights && previous.materials === hit.terrain.materials &&
        previous.caveFloors === hit.terrain.caveFloors && previous.caveCeilings === hit.terrain.caveCeilings &&
        previous.cuts === hit.terrain.cuts && previous.tides === hit.terrain.tides && previous.waterLevel === hit.terrain.waterLevel) return;
    host.onTerrainUpdate(hit.id, hit.terrain);
  };
}
