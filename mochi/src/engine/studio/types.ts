// Studio 3D World Builder type definitions and object schemas
// Defines placed 3D primitives, gizmo transform coordinates, and script associations

import type { ConstraintDef, ParticleDef, TerrainData, ProximityPromptDef, BillboardGuiDef, SurfaceGuiDef, HighlightDef } from './advancedTypes';
import type { SoundDef } from './soundTypes';
import type { LightDef } from './lightTypes';
import type { CharacterRigDef } from './rigTypes';

export type StudioObjectType =
  | 'block'
  | 'sphere'
  | 'cylinder'
  | 'ramp'
  | 'platform'
  | 'coin'
  | 'jump_pad'
  | 'hazard'
  | 'spawn'
  | 'agent'
  | 'model'
  | 'terrain'
  | 'constraint'
  | 'particle'
  | 'sound'
  | 'light'
  | 'folder'
  | 'proximity_prompt'
  | 'billboard_gui'
  | 'surface_gui'
  | 'highlight'
  | 'module_script'
  | 'remote_event'
  | 'remote_function'
  | 'bindable_event'
  | 'tool'
  | 'seat'
  | 'vehicle_seat';


export type StudioMaterial = 'plastic' | 'neon' | 'metal' | 'glass' | 'wood';

export interface StudioVec3 {
  x: number;
  y: number;
  z: number;
}

export interface StudioObject {
  id: string;
  name: string;
  type: StudioObjectType;
  position: StudioVec3;
  rotation: StudioVec3; // Radians in data model, degrees in inspector UI
  scale: StudioVec3;
  color: string;
  material?: StudioMaterial;
  materialTexture?: string | null; // PBR preset id from the bundled CC0 library
  textureAccessId?: string | null; // access id of a creator-uploaded texture (must exist)
  textureUrl?: string | null; // resolved URL for the uploaded texture
  anchored?: boolean; // Default true: frozen in space against gravity
  canCollide?: boolean; // Default true: solid barrier vs pass-through trigger
  parentId?: string | null;
  serviceId?: import('./services').StudioServiceId;
  luaScript?: string;
  assetUrl?: string; // Content-addressed GLB/GLTF URL for model objects
  assetKey?: string;
  assetHash?: string; // SHA-256 digest, also used for deduplication
  assetSizeBytes?: number;
  assetContentType?: string;
  terrain?: TerrainData; // Voxel heightfield, RLE encoded (see terrainCodec.ts)
  constraint?: ConstraintDef; // Joint linking two other object ids
  particle?: ParticleDef; // Emitter settings
  sound?: SoundDef; // 3D spatial sound emitter settings
  light?: LightDef; // 3D dynamic PointLight / SpotLight settings
  rig?: CharacterRigDef; // 6-part humanoid dummy rig customization
  proximityPrompt?: ProximityPromptDef;
  billboardGui?: BillboardGuiDef;
  surfaceGui?: SurfaceGuiDef;
  highlight?: HighlightDef;
  transparency?: number;
  canQuery?: boolean;
  castShadow?: boolean;
  neutral?: boolean;
  spawnZone?: string;
  attributes?: Record<string, string | number | boolean>;
  tags?: string[];
  toolTip?: string;
  canBeDropped?: boolean;
  requiresHandle?: boolean;
  gripOffset?: StudioVec3;
  gripRotation?: StudioVec3;
  maxSpeed?: number;
  torque?: number;
  turnSpeed?: number;
  seatDisabled?: boolean;
}

export interface StudioSceneSnapshot {
  version: string;
  title: string;
  objects: StudioObject[];
  createdAt: string;
  animations?: import('../animation/clip').MochiAnimationClip[];
  // Optional parameter-driven state graph. When present the runtime plays clips
  // through transitions instead of starting them all at once.
  animationStateMachine?: import('../animation/stateMachine').AnimStateMachineDef;
}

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
