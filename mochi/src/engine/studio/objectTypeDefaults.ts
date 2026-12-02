// Default visual & script presets for each StudioObjectType.
// Extracted from types.ts so StudioObject stays well below the 300-line SRP ceiling.

import type { StudioObjectType, StudioVec3 } from './types';

export const OBJECT_TYPE_DEFAULTS: Record<
  StudioObjectType,
  { label: string; defaultColor: string; defaultScale: StudioVec3; defaultScript?: string }
> = {
  block: {
    label: 'Cube Block',
    defaultColor: '#6366f1',
    defaultScale: { x: 2, y: 2, z: 2 },
    defaultScript: '-- Solid static geometry block\nprint("Block placed")'
  },
  sphere: {
    label: 'Sphere',
    defaultColor: '#f472b6',
    defaultScale: { x: 2, y: 2, z: 2 },
    defaultScript: '-- Round solid part; collider follows the widest axis\nlocal part = script.parent\nprint(part.name .. " is live")'
  },
  cylinder: {
    label: 'Cylinder',
    defaultColor: '#a78bfa',
    defaultScale: { x: 2, y: 3, z: 2 },
    defaultScript: '-- Upright pillar; perfect for towers and columns\nlocal part = script.parent\nprint(part.name .. " is live")'
  },
  ramp: {
    label: 'Ramp Wedge',
    defaultColor: '#f97316',
    defaultScale: { x: 4, y: 2, z: 4 },
    defaultScript: '-- Sloped walkway: rises along local +X. Rotate around Y to change direction.\nlocal ramp = script.parent\nprint(ramp.name .. " slope active")'
  },
  corner_wedge: {
    label: 'Corner Wedge', defaultColor: '#fb923c', defaultScale: { x: 3, y: 2, z: 3 }
  },
  truss: {
    label: 'Truss Ladder', defaultColor: '#64748b', defaultScale: { x: 2, y: 6, z: 2 }
  },
  platform: {
    label: 'Moving Platform',
    defaultColor: '#38bdf8',
    defaultScale: { x: 4, y: 0.5, z: 4 },
    defaultScript: 'local platform = script.parent\nscript.onUpdate.Connect(function(dt)\n  platform.position.x = math.sin(os.clock() * 2) * 5\nend)'
  },
  coin: {
    label: 'Collectible Coin',
    defaultColor: '#fbbf24',
    defaultScale: { x: 1, y: 0.2, z: 1 },
    defaultScript: 'local coin = script.parent\ncoin.onTouch(function(player)\n  player.addScore("Coins", 10)\n  world.playSound("coin_pickup")\n  coin.setVisible(false)\nend)'
  },
  jump_pad: {
    label: 'Impulse Jump Pad',
    defaultColor: '#10b981',
    defaultScale: { x: 3, y: 0.3, z: 3 },
    defaultScript: 'local pad = script.parent\npad.onTouch(function(player)\n  player.setVelocity(0, 18, 0)\n  world.playSound("jump_boost")\nend)'
  },
  hazard: {
    label: 'Lava Hazard',
    defaultColor: '#ef4444',
    defaultScale: { x: 4, y: 0.4, z: 4 },
    defaultScript: 'local hazard = script.parent\nhazard.onTouch(function(player)\n  player.respawn()\n  ui.showNotification("Respawned at SpawnPoint", 2)\nend)'
  },
  spawn: {
    label: 'Spawn Point',
    defaultColor: '#00a2ff',
    defaultScale: { x: 2.5, y: 0.2, z: 2.5 },
    defaultScript: '-- Player spawn origin\nworld.setSpawnPoint(script.parent.position)'
  },
  agent: {
    label: 'Agent NPC',
    defaultColor: '#22d3ee',
    defaultScale: { x: 1, y: 2, z: 1 },
    defaultScript:
      '-- NPC: walks to the point below on start, then idles\nlocal me = script.parent\nagent.moveTo(me.id, me.position.x + 6, me.position.z, 3)'
  },
  model: {
    label: 'Model Group',
    defaultColor: '#94a3b8',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Model group container'
  },
  terrain: {
    label: 'Terrain',
    defaultColor: '#4f9a4a',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Voxel terrain; sculpt with the Terrain tools'
  },
  constraint: {
    label: 'Constraint',
    defaultColor: '#c084fc',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Joint between two parts'
  },
  particle: {
    label: 'Particle Emitter',
    defaultColor: '#ffb347',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Point emitter; configure rate and lifetime'
  },
  sound: {
    label: 'Sound 3D',
    defaultColor: '#38bdf8',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- 3D spatial audio source'
  },
  light: {
    label: 'Light 3D',
    defaultColor: '#ffd699',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- 3D dynamic PointLight / SpotLight'
  },
  folder: {
    label: 'Folder',
    defaultColor: '#fef08a',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Grouping container'
  },
  proximity_prompt: {
    label: 'Proximity Prompt',
    defaultColor: '#e11d48',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Interaction prompt'
  },
  billboard_gui: {
    label: 'Billboard GUI',
    defaultColor: '#eab308',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Screen-facing GUI'
  },
  surface_gui: {
    label: 'Surface GUI',
    defaultColor: '#3b82f6',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Part-surface GUI'
  },
  highlight: {
    label: 'Highlight',
    defaultColor: '#8b5cf6',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Visual effect'
  },
  script: {
    label: 'Script',
    defaultColor: '#22c55e',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Server Script\nlocal parent = script.parent\nprint("Running Script in " .. (parent and parent.name or "Workspace"))'
  },
  local_script: {
    label: 'LocalScript',
    defaultColor: '#3b82f6',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: '-- Client LocalScript\nlocal player = players.LocalPlayer\nprint("LocalScript ready")'
  },
  module_script: {
    label: 'ModuleScript',
    defaultColor: '#60a5fa',
    defaultScale: { x: 1, y: 1, z: 1 },
    defaultScript: 'local module = {}\nreturn module'
  },
  remote_event: {
    label: 'RemoteEvent',
    defaultColor: '#f59e0b',
    defaultScale: { x: 1, y: 1, z: 1 }
  },
  remote_function: {
    label: 'RemoteFunction',
    defaultColor: '#ec4899',
    defaultScale: { x: 1, y: 1, z: 1 }
  },
  bindable_event: {
    label: 'BindableEvent',
    defaultColor: '#14b8a6',
    defaultScale: { x: 1, y: 1, z: 1 }
  },
  tool: {
    label: 'Tool',
    defaultColor: '#38bdf8',
    defaultScale: { x: 0.45, y: 0.45, z: 1.2 },
    defaultScript: '-- Equippable tool\nlocal tool = script.parent\ntool.Activated.Connect(function()\n  world.playSound("click")\nend)'
  },
  seat: {
    label: 'Seat',
    defaultColor: '#475569',
    defaultScale: { x: 1.6, y: 0.4, z: 1.6 }
  },
  vehicle_seat: {
    label: 'VehicleSeat',
    defaultColor: '#0ea5e9',
    defaultScale: { x: 1.8, y: 0.5, z: 2.0 },
    defaultScript: '-- Drivable seat (WASD / SteerFloat / ThrottleFloat)'
  }
};
