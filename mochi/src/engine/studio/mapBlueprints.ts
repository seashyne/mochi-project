// One-click complete playable 3D Map Blueprints (Terrain + Buildings + Nature + Lighting + Spawns).

import type { EnvironmentState } from '../environment/environmentTypes';
import { ATMOSPHERE_MOOD_PRESETS } from '../environment/atmospherePresets';
import { generateTerrainBiome } from '../terrain/generation/biomes';
import { sampleTerrainWorld } from '../terrain/collision/sample';
import { buildMapKitObjects, getMapKitItem } from './mapKitCatalog';
import { DEFAULT_CHARACTER_RIG } from './rigTypes';
import type { StudioObject } from './types';

export type MapBlueprintId =
  | 'village_river'
  | 'cyber_city'
  | 'tropical_island'
  | 'sky_obby'
  | 'castle_courtyard';

export interface MapBlueprintMeta {
  id: MapBlueprintId;
  name: string;
  tagline: string;
}

export interface GeneratedMapBlueprint {
  id: MapBlueprintId;
  title: string;
  description: string;
  objects: StudioObject[];
  environmentPatch: Partial<EnvironmentState>;
}

export const MAP_BLUEPRINTS: MapBlueprintMeta[] = [
  { id: 'village_river', name: 'Riverside Village', tagline: 'River terrain, bridge, cottages, forest & campfire' },
  { id: 'cyber_city', name: 'Neon Cyber City', tagline: 'Grid roads, neon towers, streetlamps & jump pads' },
  { id: 'tropical_island', name: 'Tropical Island', tagline: 'Ocean island, watchtower, trees & hidden coins' },
  { id: 'sky_obby', name: 'Sky Parkour Obby', tagline: 'Neon parkour stages, checkpoints, jump pad & goal' },
  { id: 'castle_courtyard', name: 'Fortress Courtyard', tagline: 'Castle walls, 4 corner towers, guards & torches' }
];

const moodPatch = (id: string): Partial<EnvironmentState> =>
  ATMOSPHERE_MOOD_PRESETS.find((m) => m.id === id)?.patch ?? {};

function stamp(
  out: StudioObject[],
  kitId: string,
  x: number,
  y: number,
  z: number,
  yawDeg = 0,
  tag = ''
): void {
  const item = getMapKitItem(kitId);
  if (!item) return;
  const prefix = `bp_${kitId}_${tag || out.length}`;
  out.push(...buildMapKitObjects(item, { x, y, z }, (yawDeg * Math.PI) / 180, prefix));
}

function groundY(terrainObj: StudioObject, x: number, z: number): number {
  const s = sampleTerrainWorld(terrainObj, x, z);
  return s.inBounds ? Math.max(s.groundY, s.waterY ?? s.groundY) : 0;
}

function buildRiversideVillage(): GeneratedMapBlueprint {
  const objects: StudioObject[] = [];
  const terrainData = generateTerrainBiome('river', 32, 32, 2, 1);
  terrainData.waterLevel = 2.6;
  const terrainObj: StudioObject = {
    id: 'bp_village_terrain', name: 'VillageTerrain', type: 'terrain',
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
    color: '#4f9a4a', anchored: true, canCollide: true, terrain: terrainData
  };
  objects.push(terrainObj);

  stamp(objects, 'spawn_gate', -12, groundY(terrainObj, -12, 0), 0, 0, 'spawn');
  stamp(objects, 'bridge_wood', 0, Math.max(groundY(terrainObj, 0, 0), 3.0), 0, 90, 'bridge');
  stamp(objects, 'timber_house', -16, groundY(terrainObj, -16, -12), -12, 0, 'house1');
  stamp(objects, 'timber_house', -16, groundY(terrainObj, -16, 12), 12, 180, 'house2');
  stamp(objects, 'timber_house', 15, groundY(terrainObj, 15, -10), -10, -90, 'house3');
  stamp(objects, 'campfire_fx', -8, groundY(terrainObj, -8, -6), -6, 0, 'camp');
  stamp(objects, 'streetlamp', -8, groundY(terrainObj, -8, 4), 4, 0, 'lamp1');
  stamp(objects, 'streetlamp', 9, groundY(terrainObj, 9, 4), 4, 180, 'lamp2');

  const trees: [number, number][] = [[-22, -20], [-24, -2], [-22, 20], [22, -18], [20, 12], [14, 20], [-6, -22]];
  trees.forEach(([x, z], i) => stamp(objects, i % 2 === 0 ? 'pine_tree' : 'oak_tree', x, groundY(terrainObj, x, z), z, i * 40, `t${i}`));

  return {
    id: 'village_river',
    title: 'Riverside Village',
    description: 'Playable river valley village with bridge, houses, forest, and flickering campfire.',
    objects,
    environmentPatch: moodPatch('golden_hour')
  };
}

function buildCyberCity(): GeneratedMapBlueprint {
  const objects: StudioObject[] = [
    {
      id: 'bp_city_ground', name: 'CityPlaza', type: 'platform',
      position: { x: 0, y: -0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 76, y: 1, z: 76 },
      color: '#1e293b', material: 'plastic', anchored: true, canCollide: true
    }
  ];
  for (let i = -24; i <= 24; i += 8) {
    stamp(objects, 'road_straight', 0, 0, i, 0, `rz_${i}`);
    if (i !== 0) stamp(objects, 'road_straight', i, 0, 0, 90, `rx_${i}`);
  }
  const towers: [number, number, number, string][] = [
    [-16, -16, 18, '#0ea5e9'], [16, -16, 22, '#a855f7'],
    [-16, 16, 16, '#ec4899'], [16, 16, 20, '#22d3ee'],
    [-26, 0, 14, '#38bdf8'], [26, 0, 14, '#818cf8']
  ];
  towers.forEach(([x, z, h, neon], i) => {
    objects.push(
      {
        id: `bp_tower_${i}`, name: `Skyscraper_${i + 1}`, type: 'block',
        position: { x, y: h / 2, z }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 10, y: h, z: 10 },
        color: '#0f172a', material: 'metal', anchored: true, canCollide: true
      },
      {
        id: `bp_neon_${i}`, name: `NeonTrim_${i + 1}`, type: 'block',
        position: { x, y: h + 0.35, z }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 10.4, y: 0.7, z: 10.4 },
        color: neon, material: 'neon', anchored: true, canCollide: true
      }
    );
  });
  stamp(objects, 'spawn_gate', 0, 0.25, 10, 0, 'spawn');
  stamp(objects, 'jump_pad_pro', -8, 0.25, -8, 0, 'jp1');
  stamp(objects, 'jump_pad_pro', 8, 0.25, -8, 0, 'jp2');
  stamp(objects, 'streetlamp', -6, 0, 12, 0, 'lamp1');
  stamp(objects, 'streetlamp', 6, 0, -12, 180, 'lamp2');

  return {
    id: 'cyber_city',
    title: 'Neon Cyber City',
    description: 'Futuristic grid city with neon skyscrapers, crossroads, streetlamps, and boost pads.',
    objects,
    environmentPatch: moodPatch('cyber_night')
  };
}

function buildTropicalIsland(): GeneratedMapBlueprint {
  const objects: StudioObject[] = [];
  const terrainData = generateTerrainBiome('island', 32, 32, 2, 1);
  terrainData.waterLevel = 2.6;
  const terrainObj: StudioObject = {
    id: 'bp_island_terrain', name: 'IslandTerrain', type: 'terrain',
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
    color: '#4f9a4a', anchored: true, canCollide: true, terrain: terrainData
  };
  objects.push(terrainObj);

  stamp(objects, 'spawn_gate', 0, groundY(terrainObj, 0, 8), 8, 0, 'spawn');
  stamp(objects, 'guard_tower', 0, groundY(terrainObj, 0, -8), -8, 0, 'lighthouse');
  stamp(objects, 'campfire_fx', 6, groundY(terrainObj, 6, 4), 4, 0, 'camp');
  const props: [string, number, number][] = [
    ['oak_tree', -10, -4], ['oak_tree', 10, -6], ['pine_tree', -8, 10],
    ['boulder_rock', 12, 6], ['boulder_rock', -12, 4]
  ];
  props.forEach(([kit, x, z], i) => stamp(objects, kit, x, groundY(terrainObj, x, z), z, i * 50, `p${i}`));
  [[-6, 0], [6, -2], [0, -14], [10, 2]].forEach(([x, z], i) => {
    objects.push({
      id: `bp_coin_${i}`, name: `IslandCoin_${i + 1}`, type: 'coin',
      position: { x, y: groundY(terrainObj, x, z) + 1.4, z },
      rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1.2, y: 0.25, z: 1.2 },
      color: '#fbbf24', material: 'neon', anchored: true, canCollide: false
    });
  });

  return {
    id: 'tropical_island',
    title: 'Tropical Island',
    description: 'Swimmable ocean island with watchtower lighthouse, trees, campfire, and collectible coins.',
    objects,
    environmentPatch: moodPatch('noon_clear')
  };
}

function buildSkyObby(): GeneratedMapBlueprint {
  const objects: StudioObject[] = [
    {
      id: 'bp_obby_start', name: 'StartPlatform', type: 'platform',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 8, y: 1, z: 8 },
      color: '#3b82f6', material: 'plastic', anchored: true, canCollide: true
    },
    {
      id: 'bp_obby_lava', name: 'LavaFloor', type: 'hazard',
      position: { x: 0, y: -5, z: 28 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 44, y: 1, z: 76 },
      color: '#ef4444', material: 'neon', anchored: true, canCollide: true
    }
  ];
  stamp(objects, 'spawn_gate', 0, 0.6, 0, 0, 'spawn');
  const steps: [number, number, number, string][] = [
    [0, 1.5, 9, '#a855f7'], [4, 3, 15, '#ec4899'], [-4, 4.5, 21, '#06b6d4'],
    [0, 6, 28, '#22c55e'], [0, 8, 38, '#f59e0b'], [0, 10, 48, '#fbbf24']
  ];
  steps.forEach(([x, y, z, color], i) => {
    objects.push({
      id: `bp_obby_step_${i}`, name: `Stage_${i + 1}`, type: 'platform',
      position: { x, y, z }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: i >= 3 ? 6 : 3.5, y: 0.6, z: i >= 3 ? 6 : 3.5 },
      color, material: 'neon', anchored: true, canCollide: true
    });
  });
  stamp(objects, 'checkpoint_stage', 0, 6.4, 28, 0, 'cp1');
  stamp(objects, 'jump_pad_pro', 0, 8.4, 38, 0, 'jp1');
  objects.push({
    id: 'bp_obby_trophy', name: 'VictoryTrophy', type: 'coin',
    position: { x: 0, y: 11.8, z: 48 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1.8, y: 0.35, z: 1.8 },
    color: '#fbbf24', material: 'neon', anchored: true, canCollide: false
  });

  return {
    id: 'sky_obby',
    title: 'Sky Parkour Obby',
    description: 'High-altitude parkour stages with checkpoints, boost jump pad, lava floor, and trophy goal.',
    objects,
    environmentPatch: moodPatch('golden_hour')
  };
}

function buildCastleCourtyard(): GeneratedMapBlueprint {
  const objects: StudioObject[] = [
    {
      id: 'bp_castle_floor', name: 'CourtyardStone', type: 'platform',
      position: { x: 0, y: -0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 44, y: 1, z: 44 },
      color: '#475569', material: 'plastic', anchored: true, canCollide: true
    }
  ];
  // 4 corner watchtowers
  [[-16, -16], [16, -16], [-16, 16], [16, 16]].forEach(([x, z], i) => stamp(objects, 'guard_tower', x, 0, z, 0, `tw_${i}`));
  // Perimeter walls
  for (let i = -12; i <= 12; i += 4) {
    stamp(objects, 'wall_stone', i, 0, -16, 0, `wn_${i}`);
    if (Math.abs(i) >= 4) stamp(objects, 'wall_stone', i, 0, 16, 0, `ws_${i}`);
    stamp(objects, 'wall_stone', -16, 0, i, 90, `ww_${i}`);
    stamp(objects, 'wall_stone', 16, 0, i, 90, `we_${i}`);
  }
  stamp(objects, 'spawn_gate', 0, 0.1, 10, 0, 'spawn');
  stamp(objects, 'campfire_fx', 0, 0, 0, 0, 'center_fire');
  [[-4, 13], [4, 13]].forEach(([x, z], i) => {
    objects.push({
      id: `bp_guard_${i}`, name: `CastleGuard_${i + 1}`, type: 'agent',
      position: { x, y: 0, z }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: '#64748b', anchored: true, canCollide: true,
      rig: { ...DEFAULT_CHARACTER_RIG, pose: 'guard' }
    });
  });

  return {
    id: 'castle_courtyard',
    title: 'Fortress Courtyard',
    description: 'Walled medieval fortress with 4 watchtowers, central campfire, and armored rig guards.',
    objects,
    environmentPatch: moodPatch('misty_forest')
  };
}

export function generateMapBlueprint(id: MapBlueprintId): GeneratedMapBlueprint {
  switch (id) {
    case 'cyber_city': return buildCyberCity();
    case 'tropical_island': return buildTropicalIsland();
    case 'sky_obby': return buildSkyObby();
    case 'castle_courtyard': return buildCastleCourtyard();
    case 'village_river':
    default: return buildRiversideVillage();
  }
}
