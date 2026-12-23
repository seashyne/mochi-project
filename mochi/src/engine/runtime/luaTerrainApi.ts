// Live Lua `workspace.Terrain` service API: FillBall, FillBlock, FillRegion,
// GenerateBiome, SetWaterLevel, FillMaterial, Clear, GetHeightAt, GetMaterialAt.
// Automatically updates the Three.js terrain mesh, translucent water surface, and
// physics colliders when scripts sculpt or flood the terrain at runtime.

import * as THREE from 'three';
import {
  TERRAIN_MATERIALS,
  TERRAIN_MAX_HEIGHT,
  type TerrainBiomeId,
  type TerrainData,
  type TerrainMaterialId
} from '../terrain/types';
import { createTerrainData, decodeTerrainGrid, encodeTerrainGrid } from '../terrain/data/codec';
import { carveTerrainTunnel } from '../terrain/brushes/tunnel';
import { buildTerrainGeometry, createTerrainMaterial } from '../terrain/meshing/geometry';
import { fillTerrainMaterial, fillTerrainRegion } from '../terrain/regions/fill';
import { generateTerrainBiome } from '../terrain/generation/biomes';
import { sampleTerrainWorld } from '../terrain/collision/sample';
import { syncTerrainWaterSurface } from '../terrain/water/surface';
import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias } from './luaProxyUtils';
import { readProp, toVec3 } from './types';

const MATERIAL_ALIASES: Record<string, TerrainMaterialId | 'air'> = {
  grass: 'grass', leafygrass: 'grass',
  dirt: 'dirt', ground: 'dirt', soil: 'dirt', earth: 'dirt',
  mud: 'mud',
  rock: 'rock', slate: 'rock', cobblestone: 'rock',
  sand: 'sand', sandstone: 'sand',
  snow: 'snow', glacier: 'ice', ice: 'ice',
  water: 'water', lava: 'lava', crackedlava: 'lava',
  asphalt: 'asphalt', concrete: 'asphalt', pavement: 'asphalt',
  basalt: 'basalt',
  air: 'air', empty: 'air', none: 'air'
};

function parseTerrainMaterial(raw: unknown): TerrainMaterialId | 'air' {
  if (typeof raw === 'string') {
    const clean = raw.toLowerCase().replace(/^enum\.material\./, '').replace(/[^a-z]/g, '');
    return MATERIAL_ALIASES[clean] ?? 'grass';
  }
  if (raw && typeof raw === 'object') {
    const name = readProp(raw, 'Name') ?? readProp(raw, 'name') ?? readProp(raw, 'value');
    if (typeof name === 'string') return parseTerrainMaterial(name);
  }
  return 'grass';
}

function ensureTerrainNode(deps: RuntimeApiDeps): LiveNode {
  const existing = deps.world.getAll().find((n) => n.type === 'terrain');
  if (existing) {
    if (!existing.def.terrain) existing.def.terrain = createTerrainData(24, 24);
    return existing;
  }
  const node = deps.world.spawn({
    id: 'workspace_terrain',
    name: 'Terrain',
    type: 'terrain',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#4f9a4a',
    anchored: true,
    canCollide: true,
    terrain: createTerrainData(24, 24)
  });
  return node;
}

function commitTerrainUpdate(deps: RuntimeApiDeps, node: LiveNode, nextData: TerrainData): void {
  node.def.terrain = nextData;
  if (node.mesh instanceof THREE.Mesh) {
    node.mesh.geometry.dispose();
    node.mesh.geometry = buildTerrainGeometry(nextData);
    syncTerrainWaterSurface(node.mesh, nextData);
  } else {
    const mesh = new THREE.Mesh(buildTerrainGeometry(nextData), createTerrainMaterial());
    syncTerrainWaterSurface(mesh, nextData);
    node.mesh.clear();
    node.mesh.add(mesh);
  }
  deps.onTerrainUpdated?.(node.def);
}

export function createLuaTerrainApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const api: Record<string, unknown> = {
    Name: 'Terrain',
    ClassName: 'Terrain'
  };
  const stripSelf = (raw: unknown[]): unknown[] => (raw[0] === api ? raw.slice(1) : raw);

  defineAlias(
    api,
    ['WaterLevel', 'waterLevel'],
    () => {
      const node = deps.world.getAll().find((n) => n.type === 'terrain');
      return node?.def.terrain?.waterLevel ?? 0;
    },
    (val) => {
      const node = ensureTerrainNode(deps);
      const grid = decodeTerrainGrid(node.def.terrain!);
      if (!grid) return;
      const lvl = Number(val);
      grid.waterLevel = Number.isFinite(lvl) ? Math.min(TERRAIN_MAX_HEIGHT, Math.max(0, lvl)) : 0;
      commitTerrainUpdate(deps, node, {...node.def.terrain!, ...encodeTerrainGrid(grid)});
    }
  );

  api.SetWaterLevel = (...raw: unknown[]) => {
    const [lvl] = stripSelf(raw);
    (api as { WaterLevel: unknown }).WaterLevel = lvl;
  };
  api.setWaterLevel = api.SetWaterLevel;

  defineAlias(
    api,
    ['WaterWaveSpeed', 'waterWaveSpeed'],
    () => deps.world.getAll().find((n) => n.type === 'terrain')?.def.terrain?.waterWaveSpeed ?? 2.2,
    (val) => {
      const node = ensureTerrainNode(deps);
      const next: TerrainData = { ...node.def.terrain!, waterWaveSpeed: Math.max(0, Math.min(12, Number(val) || 2.2)) };
      commitTerrainUpdate(deps, node, next);
    }
  );

  defineAlias(
    api,
    ['WaterWaveSize', 'waterWaveSize'],
    () => deps.world.getAll().find((n) => n.type === 'terrain')?.def.terrain?.waterWaveHeight ?? 0.12,
    (val) => {
      const node = ensureTerrainNode(deps);
      const next: TerrainData = { ...node.def.terrain!, waterWaveHeight: Math.max(0, Math.min(2, Number(val) || 0.12)) };
      commitTerrainUpdate(deps, node, next);
    }
  );

  api.SetWaterWave = (...raw: unknown[]) => {
    const [speedRaw, heightRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const next: TerrainData = {
      ...node.def.terrain!,
      waterWaveSpeed: Math.max(0, Math.min(12, Number(speedRaw) || 2.2)),
      waterWaveHeight: Math.max(0, Math.min(2, Number(heightRaw) || 0.12))
    };
    commitTerrainUpdate(deps, node, next);
  };
  api.setWaterWave = api.SetWaterWave;

  api.FillBall = (...raw: unknown[]) => {
    const [centerRaw, radiusRaw, matRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const center = toVec3(centerRaw, { x: 0, y: 2, z: 0 });
    const radius = Math.max(0.5, Number(radiusRaw) || 4);
    const material = parseTerrainMaterial(matRaw);
    const next = fillTerrainRegion(node.def.terrain!, {
      shape: 'ball',
      localX: center.x - node.def.position.x,
      localY: center.y - node.def.position.y,
      localZ: center.z - node.def.position.z,
      radius,
      material
    });
    commitTerrainUpdate(deps, node, next);
  };
  api.fillBall = api.FillBall;

  api.FillBlock = (...raw: unknown[]) => {
    const [posOrCf, sizeRaw, matRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const posObj = readProp(posOrCf, 'Position') ?? readProp(posOrCf, 'position') ?? posOrCf;
    const center = toVec3(posObj, { x: 0, y: 2, z: 0 });
    const size = toVec3(sizeRaw, { x: 6, y: 4, z: 6 });
    const material = parseTerrainMaterial(matRaw);
    const next = fillTerrainRegion(node.def.terrain!, {
      shape: 'block',
      localX: center.x - node.def.position.x,
      localY: center.y - node.def.position.y,
      localZ: center.z - node.def.position.z,
      sizeX: size.x,
      sizeY: size.y,
      sizeZ: size.z,
      material
    });
    commitTerrainUpdate(deps, node, next);
  };
  api.fillBlock = api.FillBlock;
  api.FillRegion = api.FillBlock;

  api.FillMaterial = (...raw: unknown[]) => {
    const [matRaw, heightRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const mat = parseTerrainMaterial(matRaw);
    const resolvedMat: TerrainMaterialId = mat === 'air' ? 'grass' : mat;
    const h = heightRaw !== undefined ? Number(heightRaw) : undefined;
    commitTerrainUpdate(deps, node, fillTerrainMaterial(node.def.terrain!, resolvedMat, h));
  };
  api.fillMaterial = api.FillMaterial;

  api.GenerateBiome = (...raw: unknown[]) => {
    const [biomeRaw, widthRaw, depthRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const current = node.def.terrain!;
    const biomeStr = String(biomeRaw ?? 'hills').toLowerCase().trim() as TerrainBiomeId;
    const w = Number(widthRaw) || current.width || 24;
    const d = Number(depthRaw) || current.depth || 24;
    const next = {...generateTerrainBiome(biomeStr, w, d, current.cellSize, current.voxelHeight),
      smooth:current.smooth, palette:current.palette, waterTint:current.waterTint};
    commitTerrainUpdate(deps, node, next);
  };
  api.generateBiome = api.GenerateBiome;

  api.Clear = () => {
    const node = ensureTerrainNode(deps);
    const next = fillTerrainMaterial(node.def.terrain!, 'grass', 0);
    commitTerrainUpdate(deps, node, { ...next, waterLevel: 0 });
  };
  api.clear = api.Clear;

  api.GetHeightAt = (...raw: unknown[]) => {
    const [xRaw, zRaw] = stripSelf(raw);
    const node = deps.world.getAll().find((n) => n.type === 'terrain');
    if (!node) return 0;
    return sampleTerrainWorld(node.def, Number(xRaw) || 0, Number(zRaw) || 0).groundY;
  };
  api.getHeightAt = api.GetHeightAt;

  api.GetWaterHeightAt = (...raw: unknown[]) => {
    const [xRaw, zRaw] = stripSelf(raw);
    const node = deps.world.getAll().find((n) => n.type === 'terrain');
    if (!node) return 0;
    return sampleTerrainWorld(node.def, Number(xRaw) || 0, Number(zRaw) || 0).waterY ?? 0;
  };
  api.getWaterHeightAt = api.GetWaterHeightAt;

  api.GetMaterialAt = (...raw: unknown[]) => {
    const [xRaw, zRaw] = stripSelf(raw);
    const node = deps.world.getAll().find((n) => n.type === 'terrain');
    if (!node) return 'air';
    const sample = sampleTerrainWorld(node.def, Number(xRaw) || 0, Number(zRaw) || 0);
    return sample.inBounds ? sample.material : 'air';
  };
  api.getMaterialAt = api.GetMaterialAt;

  api.GetMaterials = () => [...TERRAIN_MATERIALS];

  api.CarveCave = (...raw: unknown[]) => {
    const [centerRaw, radiusRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const center = toVec3(centerRaw, { x: 0, y: 4, z: 0 });
    const radius = Math.max(1.5, Number(radiusRaw) || 4);
    const lx = center.x - node.def.position.x;
    const ly = center.y - node.def.position.y;
    const lz = center.z - node.def.position.z;
    const next = carveTerrainTunnel(node.def.terrain!, {
      startX: lx, startY: ly, startZ: lz,
      endX: lx, endY: ly, endZ: lz,
      radius
    });
    commitTerrainUpdate(deps, node, next);
  };
  api.carveCave = api.CarveCave;

  api.CarveTunnel = (...raw: unknown[]) => {
    const [startRaw, endRaw, radiusRaw] = stripSelf(raw);
    const node = ensureTerrainNode(deps);
    const start = toVec3(startRaw, { x: 0, y: 4, z: -8 });
    const end = toVec3(endRaw, { x: 0, y: 4, z: 8 });
    const radius = Math.max(1.5, Number(radiusRaw) || 4);
    const next = carveTerrainTunnel(node.def.terrain!, {
      startX: start.x - node.def.position.x,
      startY: start.y - node.def.position.y,
      startZ: start.z - node.def.position.z,
      endX: end.x - node.def.position.x,
      endY: end.y - node.def.position.y,
      endZ: end.z - node.def.position.z,
      radius
    });
    commitTerrainUpdate(deps, node, next);
  };
  api.carveTunnel = api.CarveTunnel;

  return api;
}
