import * as THREE from 'three';
import { TERRAIN_MATERIAL_COLORS, type TerrainBrush } from '../../terrain/types';

const BRUSH_CURSOR_NAME = 'TerrainBrushCursor';

/** Updates a live 3D ring cursor showing the terrain brush footprint in the Studio viewport. */
export function updateTerrainBrushCursor(
  scene: THREE.Scene | null,
  hit: { worldX: number; worldY: number; worldZ: number; cellSize: number } | null,
  brush: TerrainBrush | null
): void {
  if (!scene) return;
  let ring = scene.getObjectByName(BRUSH_CURSOR_NAME) as THREE.Mesh | undefined;
  if (!hit || !brush) {
    if (ring) ring.visible = false;
    return;
  }
  const box = brush.shape === 'box';
  if (ring && ring.userData.box !== box) {
    ring.geometry.dispose();
    (ring.material as THREE.Material).dispose();
    scene.remove(ring);
    ring = undefined;
  }
  if (!ring) {
    const geom = new THREE.RingGeometry(0.94, 1.0, box ? 4 : 64, 1, box ? Math.PI / 4 : 0);
    geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false
    });
    ring = new THREE.Mesh(geom, mat);
    ring.userData.box = box;
    ring.name = BRUSH_CURSOR_NAME;
    ring.renderOrder = 10;
    scene.add(ring);
  }
  const colorHex =
    brush.tool === 'paint' ? TERRAIN_MATERIAL_COLORS[brush.material]
      : brush.tool === 'water' ? '#2f89d8'
      : brush.tool === 'raise' ? '#10b981'
      : brush.tool === 'lower' || brush.tool === 'erase' ? '#f59e0b'
      : '#38bdf8';
  if (ring.material instanceof THREE.MeshBasicMaterial) ring.material.color.set(colorHex);
  const worldRadius = Math.max(0.5, (box ? (brush.radius + 0.5) * Math.SQRT2 : brush.radius) * hit.cellSize);
  ring.position.set(hit.worldX, hit.worldY + 0.08, hit.worldZ);
  ring.scale.set(worldRadius, 1, worldRadius);
  ring.visible = true;
}
