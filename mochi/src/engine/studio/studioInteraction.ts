// Pure viewport interaction helpers: terrain sculpt picking, brush cursor hover,
// and object picking. Extracted so StudioScene can stay within the SRP line ceiling.

import type * as THREE from 'three';
import { isEditableTerrain } from './terrainTarget';
import type { StudioObject } from './types';
import type { TerrainBrush, TerrainData } from './advancedTypes';
import { createTerrainData, decodeTerrainGrid, terrainCellAt } from './terrainCodec';
import { applyTerrainBrush } from './terrainEdit';
import { resolveTerrainBrushHit } from './terrainWaterAndPhysics';
import { pickTerrainFloor } from './terrainSelection';
import { pickStudioObject } from './studioViewportInput';

export interface StudioEntry {
  data: StudioObject;
  mesh: THREE.Object3D;
}

export interface SculptHit {
  id: string;
  terrain: TerrainData;
  cursor: { worldX: number; worldY: number; worldZ: number; cellSize: number } | null;
}

function meshesOf(entries: Map<string, StudioEntry>): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const entry of entries.values()) {
    if ((entry.data.serviceId ?? 'workspace') !== 'workspace') continue;
    if (entry.mesh.visible === false) continue;
    out.push(entry.mesh);
  }
  return out;
}

function terrainMeshesOf(entries: Map<string, StudioEntry>, targetId?: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const entry of entries.values()) {
    if ((!targetId || entry.data.id === targetId) && isEditableTerrain(entry.data)) out.push(entry.mesh);
  }
  return out;
}

/** Ray-picks a Terrain object and returns the world-space brush cursor footprint. */
export function hoverTerrainAt(
  camera: THREE.Camera | null,
  entries: Map<string, StudioEntry>,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  targetId?: string
): ReturnType<typeof resolveTerrainBrushHit> {
  if (!camera) return null;
  const targets = terrainMeshesOf(entries, targetId);
  if (targets.length === 0) return null;
  const pick = pickStudioObject(camera, targets, canvas, clientX, clientY)
    ?? (targetId ? pickTerrainFloor(camera, targets[0], canvas, clientX, clientY) : null);
  const id = pick?.root.userData.id as string | undefined;
  const entry = id ? entries.get(id) : undefined;
  if (!id || !entry || entry.data.type !== 'terrain' || !pick) return null;
  const data = entry.data.terrain ?? createTerrainData();
  return resolveTerrainBrushHit(entry.mesh, data, pick.point);
}

/** Ray-picks a Terrain object and applies one brush stroke. Returns null on miss. */
export function sculptTerrainAt(
  camera: THREE.Camera | null,
  entries: Map<string, StudioEntry>,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  brush: TerrainBrush | null,
  targetId = brush?.targetId
): SculptHit | null {
  if (!camera || !brush) return null;
  const targets = terrainMeshesOf(entries, targetId);
  if (!targets.length) return null;
  const pick = pickStudioObject(camera, targets, canvas, clientX, clientY)
    ?? (targetId ? pickTerrainFloor(camera, targets[0], canvas, clientX, clientY) : null);
  const id = pick?.root.userData.id as string | undefined;
  const entry = id ? entries.get(id) : undefined;
  if (!id || !entry || entry.data.type !== 'terrain' || !pick) return null;
  const data = entry.data.terrain ?? createTerrainData();
  const grid = decodeTerrainGrid(data);
  if (!grid) return null;
  const cell = terrainCellAt(grid, entry.mesh.worldToLocal(pick.point.clone()));
  if (!cell) return null;
  const nextTerrain = applyTerrainBrush(data, cell.x, cell.z, brush);
  const cursorHit = resolveTerrainBrushHit(entry.mesh, nextTerrain, pick.point);
  return {
    id,
    terrain: nextTerrain,
    cursor: cursorHit
      ? { worldX: cursorHit.worldX, worldY: cursorHit.worldY, worldZ: cursorHit.worldZ, cellSize: cursorHit.cellSize }
      : null
  };
}

/** Resolves the object id under the cursor, walking up to the owning root. */
export function selectionIdAt(
  camera: THREE.Camera | null,
  entries: Map<string, StudioEntry>,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number
): string | undefined {
  if (!camera) return undefined;
  const pick = pickStudioObject(
    camera,
    meshesOf(entries),
    canvas,
    clientX,
    clientY,
    (id) => {
      const entry = entries.get(id);
      return Boolean(entry && !entry.data.locked && entry.data.canQuery !== false);
    }
  );
  return pick?.root.userData.id as string | undefined;
}

/** Renders one fresh frame and scales it down to a compact JPEG data URL thumbnail. */
export function captureRendererThumbnail(
  renderer: THREE.WebGLRenderer | null,
  scene: THREE.Scene | null,
  camera: THREE.Camera | null,
  maxWidth = 320,
  maxHeight = 180
): string | null {
  if (!renderer || !scene || !camera || typeof document === 'undefined') return null;
  try {
    renderer.render(scene, camera);
    const src = renderer.domElement;
    if (!src || !src.width || !src.height) return null;
    const out = document.createElement('canvas');
    out.width = maxWidth;
    out.height = maxHeight;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(src, 0, 0, maxWidth, maxHeight);
    const url = out.toDataURL('image/jpeg', 0.72);
    return url.startsWith('data:image/') ? url : null;
  } catch {
    return null;
  }
}
