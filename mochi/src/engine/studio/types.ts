// Studio 3D World Builder type definitions and object schemas
// Defines placed 3D primitives, gizmo transform coordinates, and script associations

import type { ConstraintDef, ParticleDef, TerrainData, ProximityPromptDef, BillboardGuiDef, SurfaceGuiDef, HighlightDef } from './advancedTypes';
import type { SoundDef } from './soundTypes';
import type { LightDef } from './lightTypes';
import type { CharacterRigDef } from './rigTypes';
import type { CsgSerializedMesh } from './partGeometries';

export type StudioObjectType =
  | 'block'
  | 'sphere'
  | 'cylinder'
  | 'ramp'
  | 'corner_wedge'
  | 'truss'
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
  | 'script'
  | 'local_script'
  | 'module_script'
  | 'remote_event'
  | 'remote_function'
  | 'bindable_event'
  | 'tool'
  | 'seat'
  | 'vehicle_seat';


export type StudioMaterial =
  | 'plastic' | 'smooth_plastic' | 'neon' | 'metal' | 'glass' | 'wood' | 'wood_planks'
  | 'brick' | 'concrete' | 'cobblestone' | 'slate' | 'marble' | 'diamond_plate' | 'ice' | 'force_field';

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
  textureAccessId?: string | null; // access id of a creator-uploaded albedo texture
  textureUrl?: string | null; // resolved URL for the uploaded albedo texture
  normalTextureAccessId?: string | null;
  normalTextureUrl?: string | null;
  roughnessTextureAccessId?: string | null;
  roughnessTextureUrl?: string | null;
  metalnessTextureAccessId?: string | null;
  metalnessTextureUrl?: string | null;
  aoTextureAccessId?: string | null;
  aoTextureUrl?: string | null;
  anchored?: boolean; // Default true: frozen in space against gravity
  canCollide?: boolean; // Default true: solid barrier vs pass-through trigger
  parentId?: string | null;
  serviceId?: import('./services').StudioServiceId;
  luaScript?: string;
  assetAccessId?: string | null; // Stable access id (acc_...) for an uploaded model; preferred over assetUrl
  assetUrl?: string; // Content-addressed GLB/GLTF URL for model objects (resolved or legacy)
  modelAnimation?: number | null; // Clip index in the imported asset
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
  visible?: boolean;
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
  locked?: boolean;
  reflectance?: number;
  friction?: number;
  elasticity?: number;
  canTouch?: boolean;
  csgMesh?: CsgSerializedMesh;
  csgSources?: StudioObject[];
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

export { OBJECT_TYPE_DEFAULTS } from './objectTypeDefaults';
