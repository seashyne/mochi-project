// Modular 3D Map Builder Kit: snap-ready architectural pieces, nature props,
// and gameplay elements that stamp as clean grouped StudioObjects on click.

import type { StudioMaterial, StudioObject, StudioObjectType, StudioVec3 } from './types';
import type { LightDef } from './lightTypes';
import type { ParticleDef } from './advancedTypes';
import { PARTICLE_PRESETS } from './particlePresets';

export type MapKitCategory = 'structure' | 'nature' | 'gameplay';

export interface MapKitPartSpec {
  name: string;
  type: StudioObjectType;
  offset: StudioVec3;
  scale: StudioVec3;
  rotation?: StudioVec3;
  color: string;
  material?: StudioMaterial;
  transparency?: number;
  canCollide?: boolean;
  tags?: string[];
  luaScript?: string;
  light?: LightDef;
  particle?: ParticleDef;
}

export interface MapKitItem {
  id: string;
  name: string;
  category: MapKitCategory;
  gridSize: number;
  footprint: StudioVec3;
  previewColor: string;
  parts: MapKitPartSpec[];
}

const CAMPFIRE_PARTICLE = PARTICLE_PRESETS[0].def;
const WARM_LIGHT: LightDef = {
  kind: 'point', color: '#ff9d47', intensity: 16, range: 18, decay: 1.6,
  angle: 0.6, penumbra: 0.35, castShadow: false, flicker: 'candle', enabled: true
};
const LAMP_SPOT: LightDef = {
  kind: 'spot', color: '#fff0cc', intensity: 28, range: 28, decay: 1.5,
  angle: 0.72, penumbra: 0.45, castShadow: false, flicker: 'none', enabled: true
};

export const MAP_KIT_CATALOG: MapKitItem[] = [
  // Structure
  {
    id: 'wall_stone', name: 'Stone Wall', category: 'structure', gridSize: 2,
    footprint: { x: 4, y: 4, z: 0.6 }, previewColor: '#64748b',
    parts: [{ name: 'Wall', type: 'block', offset: { x: 0, y: 2, z: 0 }, scale: { x: 4, y: 4, z: 0.6 }, color: '#64748b', material: 'plastic' }]
  },
  {
    id: 'floor_tile', name: 'Floor Slab', category: 'structure', gridSize: 2,
    footprint: { x: 4, y: 0.4, z: 4 }, previewColor: '#475569',
    parts: [{ name: 'FloorTile', type: 'platform', offset: { x: 0, y: 0.2, z: 0 }, scale: { x: 4, y: 0.4, z: 4 }, color: '#475569', material: 'plastic' }]
  },
  {
    id: 'stairs_ramp', name: 'Stairs / Ramp', category: 'structure', gridSize: 2,
    footprint: { x: 4, y: 2, z: 4 }, previewColor: '#94a3b8',
    parts: [{ name: 'StairRamp', type: 'ramp', offset: { x: 0, y: 1, z: 0 }, scale: { x: 4, y: 2, z: 4 }, color: '#94a3b8', material: 'plastic' }]
  },
  {
    id: 'pillar_stone', name: 'Stone Pillar', category: 'structure', gridSize: 2,
    footprint: { x: 1.6, y: 5, z: 1.6 }, previewColor: '#94a3b8',
    parts: [
      { name: 'Base', type: 'block', offset: { x: 0, y: 0.25, z: 0 }, scale: { x: 1.6, y: 0.5, z: 1.6 }, color: '#475569' },
      { name: 'Column', type: 'cylinder', offset: { x: 0, y: 2.5, z: 0 }, scale: { x: 1.1, y: 4.2, z: 1.1 }, color: '#94a3b8' },
      { name: 'Capital', type: 'block', offset: { x: 0, y: 4.75, z: 0 }, scale: { x: 1.6, y: 0.5, z: 1.6 }, color: '#475569' }
    ]
  },
  {
    id: 'road_straight', name: 'City Road', category: 'structure', gridSize: 4,
    footprint: { x: 8, y: 0.24, z: 8 }, previewColor: '#334155',
    parts: [
      { name: 'Asphalt', type: 'platform', offset: { x: 0, y: 0.1, z: 0 }, scale: { x: 8, y: 0.2, z: 8 }, color: '#272b33' },
      { name: 'StripeA', type: 'block', offset: { x: 0, y: 0.22, z: -2 }, scale: { x: 0.3, y: 0.05, z: 2.2 }, color: '#f8fafc', canCollide: false },
      { name: 'StripeB', type: 'block', offset: { x: 0, y: 0.22, z: 2 }, scale: { x: 0.3, y: 0.05, z: 2.2 }, color: '#f8fafc', canCollide: false }
    ]
  },
  {
    id: 'bridge_wood', name: 'Timber Bridge', category: 'structure', gridSize: 2,
    footprint: { x: 5, y: 1.4, z: 12 }, previewColor: '#92400e',
    parts: [
      { name: 'Deck', type: 'platform', offset: { x: 0, y: 0.25, z: 0 }, scale: { x: 4.6, y: 0.5, z: 12 }, color: '#8b5a2b', material: 'wood' },
      { name: 'RailLeft', type: 'block', offset: { x: -2.1, y: 1.0, z: 0 }, scale: { x: 0.25, y: 1.0, z: 12 }, color: '#6b4226', material: 'wood' },
      { name: 'RailRight', type: 'block', offset: { x: 2.1, y: 1.0, z: 0 }, scale: { x: 0.25, y: 1.0, z: 12 }, color: '#6b4226', material: 'wood' }
    ]
  },
  {
    id: 'timber_house', name: 'Timber House', category: 'structure', gridSize: 2,
    footprint: { x: 7, y: 6.4, z: 7 }, previewColor: '#b45309',
    parts: [
      { name: 'Floor', type: 'platform', offset: { x: 0, y: 0.25, z: 0 }, scale: { x: 6.8, y: 0.5, z: 6.8 }, color: '#475569' },
      { name: 'BackWall', type: 'block', offset: { x: 0, y: 2.25, z: -3.1 }, scale: { x: 6.4, y: 3.5, z: 0.5 }, color: '#d6c7a9', material: 'wood' },
      { name: 'LeftWall', type: 'block', offset: { x: -3.1, y: 2.25, z: 0 }, scale: { x: 0.5, y: 3.5, z: 6.4 }, color: '#d6c7a9', material: 'wood' },
      { name: 'RightWall', type: 'block', offset: { x: 3.1, y: 2.25, z: 0 }, scale: { x: 0.5, y: 3.5, z: 6.4 }, color: '#d6c7a9', material: 'wood' },
      { name: 'FrontLeft', type: 'block', offset: { x: -2.0, y: 2.25, z: 3.1 }, scale: { x: 2.2, y: 3.5, z: 0.5 }, color: '#d6c7a9', material: 'wood' },
      { name: 'FrontRight', type: 'block', offset: { x: 2.0, y: 2.25, z: 3.1 }, scale: { x: 2.2, y: 3.5, z: 0.5 }, color: '#d6c7a9', material: 'wood' },
      { name: 'RoofBase', type: 'block', offset: { x: 0, y: 4.35, z: 0 }, scale: { x: 7.4, y: 0.7, z: 7.4 }, color: '#7c2d12', material: 'wood' },
      { name: 'RoofTop', type: 'block', offset: { x: 0, y: 5.2, z: 0 }, scale: { x: 5.2, y: 1.0, z: 5.2 }, color: '#9a3412', material: 'wood' },
      { name: 'InteriorLamp', type: 'light', offset: { x: 0, y: 3.2, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: '#ff9d47', canCollide: false, light: WARM_LIGHT }
    ]
  },
  {
    id: 'guard_tower', name: 'Watchtower', category: 'structure', gridSize: 2,
    footprint: { x: 4.6, y: 10, z: 4.6 }, previewColor: '#64748b',
    parts: [
      { name: 'TowerCore', type: 'block', offset: { x: 0, y: 4, z: 0 }, scale: { x: 3.8, y: 8, z: 3.8 }, color: '#64748b' },
      { name: 'Deck', type: 'platform', offset: { x: 0, y: 8.3, z: 0 }, scale: { x: 5.0, y: 0.6, z: 5.0 }, color: '#475569' },
      { name: 'TorchLight', type: 'light', offset: { x: 0, y: 9.6, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: '#ff9d47', canCollide: false, light: WARM_LIGHT }
    ]
  },

  // Nature & Props
  {
    id: 'pine_tree', name: 'Pine Tree', category: 'nature', gridSize: 1,
    footprint: { x: 2.6, y: 6.2, z: 2.6 }, previewColor: '#166534',
    parts: [
      { name: 'Trunk', type: 'cylinder', offset: { x: 0, y: 1.4, z: 0 }, scale: { x: 0.65, y: 2.8, z: 0.65 }, color: '#6b4226', material: 'wood' },
      { name: 'FoliageLow', type: 'cylinder', offset: { x: 0, y: 3.4, z: 0 }, scale: { x: 2.6, y: 1.8, z: 2.6 }, color: '#166534' },
      { name: 'FoliageTop', type: 'sphere', offset: { x: 0, y: 5.0, z: 0 }, scale: { x: 1.9, y: 2.0, z: 1.9 }, color: '#15803d' }
    ]
  },
  {
    id: 'oak_tree', name: 'Oak Tree', category: 'nature', gridSize: 1,
    footprint: { x: 3.4, y: 5.6, z: 3.4 }, previewColor: '#22c55e',
    parts: [
      { name: 'Trunk', type: 'cylinder', offset: { x: 0, y: 1.6, z: 0 }, scale: { x: 0.8, y: 3.2, z: 0.8 }, color: '#78350f', material: 'wood' },
      { name: 'Canopy', type: 'sphere', offset: { x: 0, y: 4.1, z: 0 }, scale: { x: 3.5, y: 3.0, z: 3.5 }, color: '#22c55e' }
    ]
  },
  {
    id: 'boulder_rock', name: 'Rock Boulder', category: 'nature', gridSize: 1,
    footprint: { x: 2.6, y: 1.8, z: 2.4 }, previewColor: '#7b7f88',
    parts: [
      { name: 'RockMain', type: 'sphere', offset: { x: 0, y: 0.8, z: 0 }, scale: { x: 2.4, y: 1.6, z: 2.1 }, color: '#64748b' },
      { name: 'RockSide', type: 'sphere', offset: { x: 0.9, y: 0.5, z: 0.5 }, scale: { x: 1.2, y: 1.0, z: 1.1 }, color: '#475569' }
    ]
  },
  {
    id: 'streetlamp', name: 'Streetlamp', category: 'nature', gridSize: 1,
    footprint: { x: 1.2, y: 6.2, z: 1.2 }, previewColor: '#facc15',
    parts: [
      { name: 'Pole', type: 'cylinder', offset: { x: 0, y: 3.0, z: 0 }, scale: { x: 0.26, y: 6.0, z: 0.26 }, color: '#334155', material: 'metal' },
      { name: 'LampHead', type: 'block', offset: { x: 0, y: 6.0, z: 0.4 }, scale: { x: 0.5, y: 0.25, z: 0.9 }, color: '#fef08a', material: 'neon' },
      { name: 'SpotBeam', type: 'light', offset: { x: 0, y: 5.7, z: 0.5 }, scale: { x: 1, y: 1, z: 1 }, color: '#fff0cc', canCollide: false, light: LAMP_SPOT }
    ]
  },
  {
    id: 'campfire_fx', name: 'Campfire FX', category: 'nature', gridSize: 1,
    footprint: { x: 2, y: 1.6, z: 2 }, previewColor: '#f97316',
    parts: [
      { name: 'LogA', type: 'cylinder', offset: { x: 0, y: 0.25, z: 0 }, rotation: { x: 0, y: 0.4, z: 1.57 }, scale: { x: 0.3, y: 1.6, z: 0.3 }, color: '#78350f', material: 'wood' },
      { name: 'LogB', type: 'cylinder', offset: { x: 0, y: 0.25, z: 0 }, rotation: { x: 1.57, y: 0.4, z: 0 }, scale: { x: 0.3, y: 1.6, z: 0.3 }, color: '#78350f', material: 'wood' },
      { name: 'FireParticles', type: 'particle', offset: { x: 0, y: 0.65, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: '#ff9d2e', canCollide: false, particle: CAMPFIRE_PARTICLE },
      { name: 'FireGlow', type: 'light', offset: { x: 0, y: 1.2, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: '#ff9d47', canCollide: false, light: WARM_LIGHT }
    ]
  },
  {
    id: 'wooden_fence', name: 'Wooden Fence', category: 'nature', gridSize: 2,
    footprint: { x: 4, y: 1.3, z: 0.3 }, previewColor: '#92400e',
    parts: [
      { name: 'PostL', type: 'block', offset: { x: -1.8, y: 0.65, z: 0 }, scale: { x: 0.25, y: 1.3, z: 0.25 }, color: '#78350f', material: 'wood' },
      { name: 'PostR', type: 'block', offset: { x: 1.8, y: 0.65, z: 0 }, scale: { x: 0.25, y: 1.3, z: 0.25 }, color: '#78350f', material: 'wood' },
      { name: 'RailTop', type: 'block', offset: { x: 0, y: 1.0, z: 0 }, scale: { x: 3.9, y: 0.18, z: 0.16 }, color: '#92400e', material: 'wood' },
      { name: 'RailMid', type: 'block', offset: { x: 0, y: 0.55, z: 0 }, scale: { x: 3.9, y: 0.18, z: 0.16 }, color: '#92400e', material: 'wood' }
    ]
  },

  // Gameplay
  {
    id: 'spawn_gate', name: 'Spawn Pad', category: 'gameplay', gridSize: 2,
    footprint: { x: 3.5, y: 0.4, z: 3.5 }, previewColor: '#00a2ff',
    parts: [{ name: 'SpawnPoint', type: 'spawn', offset: { x: 0, y: 0.15, z: 0 }, scale: { x: 3.5, y: 0.25, z: 3.5 }, color: '#00a2ff', material: 'neon' }]
  },
  {
    id: 'checkpoint_stage', name: 'Checkpoint', category: 'gameplay', gridSize: 2,
    footprint: { x: 4, y: 0.5, z: 4 }, previewColor: '#22c55e',
    parts: [{
      name: 'CheckpointPad', type: 'spawn', offset: { x: 0, y: 0.2, z: 0 }, scale: { x: 4, y: 0.35, z: 4 }, color: '#22c55e', material: 'neon',
      luaScript: 'local pad = script.parent\npad.onTouch(function(player)\n  world.setSpawnPoint(pad.position)\n  ui.showNotification("Checkpoint saved!", 2)\nend)'
    }]
  },
  {
    id: 'jump_pad_pro', name: 'Jump Pad', category: 'gameplay', gridSize: 2,
    footprint: { x: 3, y: 0.4, z: 3 }, previewColor: '#10b981',
    parts: [{ name: 'JumpPad', type: 'jump_pad', offset: { x: 0, y: 0.2, z: 0 }, scale: { x: 3, y: 0.3, z: 3 }, color: '#10b981', material: 'neon' }]
  },
  {
    id: 'water_pond', name: 'Water Pond', category: 'gameplay', gridSize: 2,
    footprint: { x: 10, y: 2.6, z: 10 }, previewColor: '#2f89d8',
    parts: [{
      name: 'WaterPoolVolume', type: 'block', offset: { x: 0, y: 1.3, z: 0 }, scale: { x: 10, y: 2.6, z: 10 },
      color: '#2f89d8', material: 'glass', transparency: 0.35, canCollide: false, tags: ['Water']
    }]
  }
];

export function getMapKitItem(id: string): MapKitItem | undefined {
  return MAP_KIT_CATALOG.find((item) => item.id === id);
}

let mapKitSequence = 0;

/** Instantiates a MapKitItem at worldPos with yaw rotation, grouping multi-part builds into a Model. */
export function buildMapKitObjects(
  item: MapKitItem,
  worldPos: StudioVec3,
  yawRadians = 0,
  idPrefix = `map_${item.id}_${Date.now().toString(36)}_${++mapKitSequence}`
): StudioObject[] {
  const cos = Math.cos(yawRadians);
  const sin = Math.sin(yawRadians);
  const rotateOffset = (off: StudioVec3): StudioVec3 => ({
    x: Number((worldPos.x + off.x * cos + off.z * sin).toFixed(3)),
    y: Number((worldPos.y + off.y).toFixed(3)),
    z: Number((worldPos.z - off.x * sin + off.z * cos).toFixed(3))
  });

  const isMulti = item.parts.length > 1;
  const groupId = isMulti ? `${idPrefix}_grp` : null;
  const out: StudioObject[] = [];

  if (groupId) {
    out.push({
      id: groupId,
      name: item.name.replace(/\s+/g, '_'),
      type: 'model',
      position: { ...worldPos },
      rotation: { x: 0, y: yawRadians, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: item.previewColor,
      anchored: true
    });
  }

  item.parts.forEach((part, idx) => {
    const pos = rotateOffset(part.offset);
    out.push({
      id: `${idPrefix}_${idx + 1}`,
      name: isMulti ? part.name : item.name.replace(/\s+/g, '_'),
      type: part.type,
      parentId: groupId,
      position: pos,
      rotation: {
        x: part.rotation?.x ?? 0,
        y: (part.rotation?.y ?? 0) + yawRadians,
        z: part.rotation?.z ?? 0
      },
      scale: { ...part.scale },
      color: part.color,
      material: part.material ?? 'plastic',
      anchored: true,
      canCollide: part.canCollide ?? true,
      ...(typeof part.transparency === 'number' ? { transparency: part.transparency } : {}),
      ...(part.tags ? { tags: [...part.tags] } : {}),
      ...(part.luaScript ? { luaScript: part.luaScript } : {}),
      ...(part.light ? { light: { ...part.light } } : {}),
      ...(part.particle ? { particle: { ...part.particle } } : {})
    });
  });

  return out;
}
