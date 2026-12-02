// Generation-stamped Grid A* pathfinder bridge into the Rust/WASM kernel.
// Copies NavGrid.blockedView() in a single memcpy into scratch memory with zero JS GC.

import { getWasmKernel } from '../physics/wasmPhysics';
import type { NavGrid, NavPoint } from './navGrid';
import type { PathOptions } from './astar';

/**
 * Returns `undefined` when WASM is unavailable (caller should fall back to TypeScript),
 * `null` when unreachable, or the full `[start ... goal]` cell path.
 */
export function findPathWasm(
  grid: NavGrid,
  start: NavPoint,
  goal: NavPoint,
  options: PathOptions = {}
): NavPoint[] | null | undefined {
  const kernel = getWasmKernel();
  if (!kernel?.astar_find_path) return undefined;

  if (!grid.isWalkable(start.x, start.y) || !grid.isWalkable(goal.x, goal.y)) return null;

  const startRegion = grid.regionAt(start.x, start.y);
  const goalRegion = grid.regionAt(goal.x, goal.y);
  if (startRegion !== 0 && goalRegion !== 0 && startRegion !== goalRegion) return null;

  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const total = grid.cellCount;
  const maxPoints = Math.min(total, 16_384);

  kernel.scratch_reset();
  const blockedPtr = kernel.scratch_alloc(total, 4);
  const outPtr = kernel.scratch_alloc(maxPoints * 8, 4);

  const mem = kernel.memory.buffer;
  new Uint8Array(mem, blockedPtr, total).set(grid.blockedView());

  const count = kernel.astar_find_path(
    blockedPtr,
    grid.width,
    grid.height,
    start.x | 0,
    start.y | 0,
    goal.x | 0,
    goal.y | 0,
    options.allowDiagonal === false ? 0 : 1,
    options.preventCornerCutting === false ? 0 : 1,
    options.maxIterations ?? 0,
    outPtr,
    maxPoints
  );

  if (count === 0) return null;

  const raw = new Uint32Array(kernel.memory.buffer, outPtr, count * 2);
  const path: NavPoint[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    path[i] = { x: raw[i * 2], y: raw[i * 2 + 1] };
  }
  return path;
}

/**
 * Runs greedy line-of-sight string-pulling (and optional collinear simplification)
 * in a single zero-allocation Rust/WASM call. Returns null when WASM is unavailable.
 */
export function smoothPathWasm(
  grid: NavGrid,
  path: NavPoint[],
  simplifyCollinear = false
): NavPoint[] | null {
  const kernel = getWasmKernel();
  if (!kernel?.smooth_nav_path) return null;
  const inLen = path.length;
  if (inLen <= 2) return path.map((point) => ({ ...point }));

  const total = grid.cellCount;
  kernel.scratch_reset();
  const blockedPtr = kernel.scratch_alloc(total, 4);
  const inPtr = kernel.scratch_alloc(inLen * 8, 4);
  const outPtr = kernel.scratch_alloc(inLen * 8, 4);

  const mem = kernel.memory.buffer;
  new Uint8Array(mem, blockedPtr, total).set(grid.blockedView());
  const inXy = new Uint32Array(mem, inPtr, inLen * 2);
  for (let i = 0; i < inLen; i += 1) {
    inXy[i * 2] = path[i].x >>> 0;
    inXy[i * 2 + 1] = path[i].y >>> 0;
  }

  const outCount = kernel.smooth_nav_path(
    blockedPtr,
    grid.width,
    grid.height,
    inPtr,
    inLen,
    simplifyCollinear ? 1 : 0,
    outPtr,
    inLen
  );

  const raw = new Uint32Array(kernel.memory.buffer, outPtr, outCount * 2);
  const out: NavPoint[] = new Array(outCount);
  for (let i = 0; i < outCount; i += 1) {
    out[i] = { x: raw[i * 2], y: raw[i * 2 + 1] };
  }
  return out;
}
