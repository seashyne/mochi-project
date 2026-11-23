// Curated starter prefabs, local persistence fallback, and multi-part model
// hierarchy serializer/instantiator for StudioPublicToolboxPanel.

import type { StudioObject, StudioObjectType } from '../../engine/studio/types';
import type { ToolboxEntry } from './StudioPublicToolboxPanel';

const STORAGE_KEY = 'mochi.community.toolbox.v1';

export const COMMUNITY_STARTER_PREFABS: ToolboxEntry[] = [
  {
    id: 'prefab_water_pool',
    creatorName: 'MochiAqua',
    kind: 'model',
    name: 'Swimmable Water Pool',
    description: 'Standalone 3D swimmable water volume with Archimedes buoyancy & swimming',
    usesCount: 540,
    verified: true,
    payload: {
      type: 'block',
      name: 'WaterPoolVolume',
      position: { x: 0, y: 1.5, z: 0 },
      scale: { x: 10, y: 3, z: 10 },
      color: '#2f89d8',
      material: 'glass',
      transparency: 0.35,
      anchored: true,
      canCollide: false,
      tags: ['Water']
    }
  },
  {
    id: 'prefab_cyber_speeder',
    creatorName: 'MochiMotors',
    kind: 'model',
    name: 'Cyber Speeder Vehicle',
    description: 'Drivable 4-wheel raycast suspension vehicle seat with chassis & wheels',
    usesCount: 412,
    verified: true,
    payload: {
      type: 'vehicle_seat',
      name: 'CyberSpeeder',
      position: { x: 0, y: 2.2, z: 0 },
      scale: { x: 2.4, y: 0.7, z: 4.2 },
      color: '#0ea5e9',
      anchored: false,
      canCollide: true,
      maxSpeed: 48,
      torque: 32,
      turnSpeed: 2.2,
      luaScript:
        'local seat = script.parent\nprint(seat.name .. " 4-wheel raycast suspension ready")',
      children: [
        {
          type: 'cylinder',
          name: 'WheelFL',
          position: { x: -1.3, y: 1.5, z: 1.5 },
          scale: { x: 0.9, y: 0.4, z: 0.9 },
          color: '#1e293b',
          anchored: false
        },
        {
          type: 'cylinder',
          name: 'WheelFR',
          position: { x: 1.3, y: 1.5, z: 1.5 },
          scale: { x: 0.9, y: 0.4, z: 0.9 },
          color: '#1e293b',
          anchored: false
        }
      ]
    }
  },
  {
    id: 'prefab_spinning_coin',
    creatorName: 'MochiTeam',
    kind: 'model',
    name: 'Spinning Gold Coin',
    description: 'Rotating collectible coin that awards +10 Coins and plays pickup audio',
    usesCount: 689,
    verified: true,
    payload: {
      type: 'coin',
      name: 'GoldCoin',
      position: { x: 0, y: 2.5, z: 0 },
      scale: { x: 1.2, y: 0.25, z: 1.2 },
      color: '#fbbf24',
      anchored: true,
      luaScript:
        'local coin = script.parent\nscript.onUpdate.Connect(function(dt)\n  coin.rotation.y = coin.rotation.y + dt * 3\nend)\ncoin.onTouch(function(player)\n  player.addScore("Coins", 10)\n  world.playSound("coin_pickup")\n  coin.setVisible(false)\nend)'
    }
  },
  {
    id: 'prefab_checkpoint_pad',
    creatorName: 'ObbyBuilder',
    kind: 'model',
    name: 'Obby Checkpoint Pad',
    description: 'Neon checkpoint stage pad that updates the player respawn position on touch',
    usesCount: 530,
    verified: true,
    payload: {
      type: 'spawn',
      name: 'CheckpointPad',
      position: { x: 0, y: 0.6, z: 0 },
      scale: { x: 4, y: 0.4, z: 4 },
      color: '#22c55e',
      material: 'neon',
      anchored: true,
      luaScript:
        'local pad = script.parent\npad.onTouch(function(player)\n  world.setSpawnPoint(pad.position)\n  ui.showNotification("Checkpoint reached!", 2)\nend)'
    }
  },
  {
    id: 'prefab_campfire_emitter',
    creatorName: 'VoxelCraft',
    kind: 'model',
    name: 'Campfire & Ember Emitter',
    description: 'Warm glowing campfire particle emitter for outdoor and cave biomes',
    usesCount: 318,
    verified: true,
    payload: {
      type: 'particle',
      name: 'CampfireEmbers',
      position: { x: 0, y: 1.2, z: 0 },
      scale: { x: 1.2, y: 1.2, z: 1.2 },
      color: '#f97316',
      anchored: true,
      particle: {
        rate: 85, lifetime: 1.0, speed: 3.4, spread: 0.55, size: 0.28,
        color: '#ff9d2e', endColor: '#ef4444', gravity: 1.5, shape: 'spark',
        opacity: 0.92, blending: 'additive', enabled: true
      },
      children: [{
        type: 'light', name: 'CampfireLight', position: { x: 0, y: 1.6, z: 0 },
        scale: { x: 1, y: 1, z: 1 }, color: '#ff9440', canCollide: false,
        light: { kind: 'point', color: '#ff9440', intensity: 18, range: 18, decay: 1.6, angle: 0.6, penumbra: 0.35, castShadow: false, flicker: 'candle', enabled: true }
      }]
    }
  },
  {
    id: 'prefab_speed_boost_script',
    creatorName: 'LuauLab',
    kind: 'script',
    name: 'Turbo Speed Boost Script',
    description: 'Luau snippet that launches players forward with a speed trail boost',
    usesCount: 274,
    verified: true,
    payload: {
      type: 'jump_pad',
      name: 'SpeedPad',
      luaScript:
        'local pad = script.parent\npad.onTouch(function(player)\n  player.setVelocity(0, 14, 28)\n  world.playSound("jump_boost")\nend)'
    }
  }
];

export function loadLocalToolboxEntries(): ToolboxEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ToolboxEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalToolboxEntry(entry: ToolboxEntry): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const existing = loadLocalToolboxEntries().filter((e) => e.id !== entry.id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...existing].slice(0, 50)));
  } catch {
    /* ignore storage quota errors */
  }
}

export function buildToolboxPayload(
  selected: StudioObject,
  allObjects: StudioObject[]
): Record<string, unknown> {
  const children = allObjects
    .filter((o) => o.parentId === selected.id)
    .map((c) => ({
      type: c.type,
      name: c.name,
      position: c.position,
      rotation: c.rotation,
      scale: c.scale,
      color: c.color,
      material: c.material,
      materialTexture: c.materialTexture,
      anchored: c.anchored,
      canCollide: c.canCollide,
      luaScript: c.luaScript,
      particle: c.particle
    }));

  return {
    type: selected.type,
    name: selected.name,
    position: selected.position,
    rotation: selected.rotation,
    scale: selected.scale,
    color: selected.color,
    material: selected.material,
    materialTexture: selected.materialTexture,
    anchored: selected.anchored,
    canCollide: selected.canCollide,
    luaScript: selected.luaScript,
    particle: selected.particle,
    terrain: selected.terrain,
    light: selected.light,
    rig: selected.rig,
    gripOffset: selected.gripOffset,
    gripRotation: selected.gripRotation,
    ...(children.length > 0 ? { children } : {})
  };
}

export function instantiateToolboxEntry(
  entry: ToolboxEntry,
  onInsertObject: (type: StudioObjectType, preset?: StudioObject) => void
): number {
  const p = entry.payload ?? {};
  const objType = (String(p.type || 'block') as StudioObjectType);
  const pos = (p.position as { x?: number; y?: number; z?: number } | undefined) ?? { x: 0, y: 2, z: 0 };
  const rot = (p.rotation as { x?: number; y?: number; z?: number } | undefined) ?? { x: 0, y: 0, z: 0 };
  const sc = (p.scale ?? p.size) as { x?: number; y?: number; z?: number } | undefined;
  const rootId = `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const rootPreset: StudioObject = {
    id: rootId,
    type: objType,
    name: String(p.name || entry.name),
    position: { x: pos.x ?? 0, y: pos.y ?? 2, z: pos.z ?? 0 },
    rotation: { x: rot.x ?? 0, y: rot.y ?? 0, z: rot.z ?? 0 },
    scale: { x: sc?.x ?? 2, y: sc?.y ?? 2, z: sc?.z ?? 2 },
    color: String(p.color || '#00a2ff'),
    anchored: typeof p.anchored === 'boolean' ? p.anchored : true,
    canCollide: typeof p.canCollide === 'boolean' ? p.canCollide : true,
    ...(typeof p.material === 'string' ? { material: p.material as StudioObject['material'] } : {}),
    ...(typeof p.materialTexture === 'string' ? { materialTexture: p.materialTexture } : {}),
    ...(typeof p.luaScript === 'string' ? { luaScript: p.luaScript } : {}),
    ...(typeof p.transparency === 'number' ? { transparency: p.transparency } : {}),
    ...(Array.isArray(p.tags) ? { tags: p.tags.map(String) } : {}),
    ...(p.particle && typeof p.particle === 'object' ? { particle: p.particle as StudioObject['particle'] } : {}),
    ...(p.terrain && typeof p.terrain === 'object' ? { terrain: p.terrain as StudioObject['terrain'] } : {}),
    ...(p.light && typeof p.light === 'object' ? { light: p.light as StudioObject['light'] } : {}),
    ...(p.rig && typeof p.rig === 'object' ? { rig: p.rig as StudioObject['rig'] } : {}),
    ...(p.gripOffset && typeof p.gripOffset === 'object' ? { gripOffset: p.gripOffset as StudioObject['gripOffset'] } : {}),
    ...(p.gripRotation && typeof p.gripRotation === 'object' ? { gripRotation: p.gripRotation as StudioObject['gripRotation'] } : {})
  };

  onInsertObject(objType, rootPreset);
  let count = 1;

  const children = Array.isArray(p.children) ? (p.children as Record<string, unknown>[]) : [];
  children.forEach((child, idx) => {
    const cType = (String(child.type || 'block') as StudioObjectType);
    const cPos = (child.position as { x?: number; y?: number; z?: number } | undefined) ?? { x: 0, y: 2, z: 0 };
    const cRot = (child.rotation as { x?: number; y?: number; z?: number } | undefined) ?? { x: 0, y: 0, z: 0 };
    const cSc = (child.scale as { x?: number; y?: number; z?: number } | undefined) ?? { x: 1, y: 1, z: 1 };
    onInsertObject(cType, {
      id: `${rootId}_c${idx + 1}`,
      parentId: rootId,
      type: cType,
      name: String(child.name || `${rootPreset.name}_Part${idx + 1}`),
      position: { x: cPos.x ?? 0, y: cPos.y ?? 2, z: cPos.z ?? 0 },
      rotation: { x: cRot.x ?? 0, y: cRot.y ?? 0, z: cRot.z ?? 0 },
      scale: { x: cSc.x ?? 1, y: cSc.y ?? 1, z: cSc.z ?? 1 },
      color: String(child.color || '#94a3b8'),
      anchored: typeof child.anchored === 'boolean' ? child.anchored : rootPreset.anchored,
      canCollide: typeof child.canCollide === 'boolean' ? child.canCollide : true,
      ...(typeof child.luaScript === 'string' ? { luaScript: child.luaScript } : {}),
      ...(child.light && typeof child.light === 'object' ? { light: child.light as StudioObject['light'] } : {})
    });
    count += 1;
  });

  return count;
}
