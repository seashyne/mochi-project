// Water mesh, depth gradient and surface waves.
import * as THREE from 'three';
import { seaAt } from '../data/columns';
import { TERRAIN_MATERIALS, type TerrainData, type TerrainMaterialId } from '../types';
import { decodeTerrainGrid } from '../data/codec';

export const WATER_MESH_NAME = 'TerrainWaterSurface';

function matIdx(id: TerrainMaterialId): number {
  const idx = TERRAIN_MATERIALS.indexOf(id);
  return idx >= 0 ? idx : 0;
}

function waterDepthColor(depthMeters: number): [number, number, number] {
  // Shallow shoreline foam/aqua (#4fd1e8) -> mid azure (#1e88e5) -> deep ocean (#164e9f)
  const t = Math.max(0, Math.min(1, depthMeters / 6));
  const r = 0.31 * (1 - t) + 0.08 * t;
  const g = 0.82 * (1 - t) + 0.31 * t;
  const b = 0.91 * (1 - t) + 0.65 * t;
  return [r, g, b];
}

/** Attaches or updates a 3D translucent water volume mesh (top surface + side walls) on a Terrain mesh. */
export function syncTerrainWaterSurface(host: THREE.Object3D, data: TerrainData): void {
  const existing = host.getObjectByName(WATER_MESH_NAME) as THREE.Mesh | undefined;
  if (existing) {
    existing.geometry.dispose();
    if (existing.material instanceof THREE.Material) existing.material.dispose();
    host.remove(existing);
  }

  const grid = decodeTerrainGrid(data);
  if (!grid) return;

  const waterIdx = matIdx('water');

  const halfW = -(grid.width * grid.cellSize) / 2;
  const halfD = -(grid.depth * grid.cellSize) / 2;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const pushTriQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    c: [number, number, number]
  ) => {
    for (const v of [p0, p1, p2, p0, p2, p3]) {
      positions.push(v[0], v[1], v[2]);
      normals.push(n[0], n[1], n[2]);
      colors.push(c[0], c[1], c[2]);
    }
  };

  const cellWaterSpan = (x: number, z: number): [number, number] | null => {
    if (x < 0 || z < 0 || x >= grid.width || z >= grid.depth) return null;
    const idx = z * grid.width + x;
    const levelY = seaAt(grid,idx) * grid.voxelHeight;
    const rawH = grid.heights[idx];
    const isWaterCell = grid.materials[idx] === waterIdx && rawH > 0;
    const floorH = isWaterCell ? (rawH >= 2 ? rawH - 1 : 0) : rawH;
    const floorY = floorH * grid.voxelHeight;
    const edge = data.smooth && levelY > 0 && floorH <= levelY / grid.voxelHeight + 1;
    const flooded = levelY > 0 && (edge || floorY < levelY || isWaterCell);
    if (!flooded && !isWaterCell) return null;
    const surfY = levelY > 0
      ? Math.max(levelY - 0.08, isWaterCell ? rawH * grid.voxelHeight + 0.06 : levelY - 0.08)
      : rawH * grid.voxelHeight + 0.06;
    return [floorY, surfY];
  };

  // 1. Top water surface quads first (so animateTerrainWater only animates top vertices)
  for (let z = 0; z < grid.depth; z++) {
    const z0 = halfD + z * grid.cellSize;
    const z1 = z0 + grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const span = cellWaterSpan(x, z);
      if (!span) continue;
      const [floorY, surfaceY] = span;
      const x0 = halfW + x * grid.cellSize;
      const x1 = x0 + grid.cellSize;
      const col = waterDepthColor(Math.max(0.5, surfaceY - floorY));
      pushTriQuad([x0, surfaceY, z0], [x0, surfaceY, z1], [x1, surfaceY, z1], [x1, surfaceY, z0], [0, 1, 0], col);
    }
  }

  const topVertexCount = positions.length / 3;

  // 2. 3D Water volume perimeter & side walls
  for (let z = 0; z < grid.depth; z++) {
    const z0 = halfD + z * grid.cellSize;
    const z1 = z0 + grid.cellSize;
    for (let x = 0; x < grid.width; x++) {
      const span = cellWaterSpan(x, z);
      if (!span) continue;
      const [floorY, surfaceY] = span;
      if (surfaceY <= floorY + 0.05) continue;
      const x0 = halfW + x * grid.cellSize;
      const x1 = x0 + grid.cellSize;
      const sideCol = waterDepthColor(Math.max(1.5, surfaceY - floorY)).map((v) => v * 0.85) as [number, number, number];

      if (!cellWaterSpan(x + 1, z) && x === grid.width - 1) {
        pushTriQuad([x1, floorY, z0], [x1, surfaceY, z0], [x1, surfaceY, z1], [x1, floorY, z1], [1, 0, 0], sideCol);
      }
      if (!cellWaterSpan(x - 1, z) && x === 0) {
        pushTriQuad([x0, floorY, z1], [x0, surfaceY, z1], [x0, surfaceY, z0], [x0, floorY, z0], [-1, 0, 0], sideCol);
      }
      if (!cellWaterSpan(x, z + 1) && z === grid.depth - 1) {
        pushTriQuad([x1, floorY, z1], [x1, surfaceY, z1], [x0, surfaceY, z1], [x0, floorY, z1], [0, 0, 1], sideCol);
      }
      if (!cellWaterSpan(x, z - 1) && z === 0) {
        pushTriQuad([x0, floorY, z0], [x0, surfaceY, z0], [x1, surfaceY, z0], [x1, floorY, z0], [0, 0, -1], sideCol);
      }
    }
  }

  if (positions.length === 0) return;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeBoundingSphere();
  geom.userData = {
    basePositions: new Float32Array(positions),
    topVertexCount,
    waveSpeed: data.waterWaveSpeed ?? 2.2,
    waveHeight: data.waterWaveHeight ?? 0.12
  };

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(data.waterTint ?? '#ffffff'), vertexColors: true, roughness: 1-(data.waterGloss ?? .88), metalness: 0.18,
    transparent: true, opacity: data.waterOpacity ?? 0.68, depthWrite: false, side: THREE.DoubleSide
  });
  const waterMesh = new THREE.Mesh(geom, mat);
  waterMesh.name = WATER_MESH_NAME;
  waterMesh.renderOrder = 2;
  host.add(waterMesh);
}

/** Animates 3D surface waves and normals on all `TerrainWaterSurface` meshes in a scene. */
export function animateTerrainWater(root: THREE.Object3D | null, timeSec: number): number {
  if (!root) return 0;
  let animatedMeshes = 0;
  root.traverse((node) => {
    if (node.name !== WATER_MESH_NAME || !(node instanceof THREE.Mesh)) return;
    const geom = node.geometry as THREE.BufferGeometry;
    const base = geom.userData?.basePositions as Float32Array | undefined;
    const topCount = Number(geom.userData?.topVertexCount) || 0;
    const speed = Number(geom.userData?.waveSpeed ?? 2.2);
    const amp = Number(geom.userData?.waveHeight ?? 0.12);
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
    const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (!base || !posAttr || !normAttr || topCount <= 0) return;

    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;
    const t = timeSec * speed;

    for (let i = 0; i < topCount; i++) {
      const o = i * 3;
      const [bx, by, bz] = [base[o], base[o + 1], base[o + 2]];
      const phaseX = bx * 0.65 + t;
      const phaseZ = bz * 0.78 - t * 0.85;
      posArr[o + 1] = by + amp * (Math.sin(phaseX) * 0.6 + Math.cos(phaseZ) * 0.4);

      const dYdX = amp * 0.39 * Math.cos(phaseX);
      const dYdZ = -amp * 0.312 * Math.sin(phaseZ);
      const invLen = 1 / Math.hypot(dYdX, 1, dYdZ);
      normArr[o] = -dYdX * invLen;
      normArr[o + 1] = invLen;
      normArr[o + 2] = -dYdZ * invLen;
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    animatedMeshes += 1;
  });
  return animatedMeshes;
}
