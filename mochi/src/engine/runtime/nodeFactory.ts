// Translates declarative specs (Studio objects, Instance.new calls) into live nodes:
// builds the mesh, derives a collider, and keeps the genre-standard class aliases in one place.

import { mountModel } from '../assets/modelLoader';
import { RigidBody } from '../physics';
import { buildPartRigidBody } from '../scene/sceneBodies';
import { buildObjectMesh } from '../studio/studioMeshBuilder';
import { OBJECT_TYPE_DEFAULTS, StudioObject, StudioObjectType } from '../studio/types';
import { LiveNode } from './liveNode';
import { NodeSpawnSpec, RuntimeVec3 } from './types';

const CLASS_ALIASES: Record<string, StudioObjectType> = {
  part: 'block',
  block: 'block',
  brick: 'block',
  cube: 'block',
  meshpart: 'block',
  sphere: 'sphere',
  ball: 'sphere',
  cylinder: 'cylinder',
  pillar: 'cylinder',
  column: 'cylinder',
  tube: 'cylinder',
  wedge: 'ramp',
  wedgepart: 'ramp',
  ramp: 'ramp',
  slope: 'ramp',
  cornerwedge: 'corner_wedge',
  cornerwedgepart: 'corner_wedge',
  truss: 'truss',
  trusspart: 'truss',
  ladder: 'truss',
  platform: 'platform',
  movingplatform: 'platform',
  coin: 'coin',
  collectible: 'coin',
  // A Configuration is a Folder with no children of its own; it groups settings.
  configuration: 'model',
  jumppad: 'jump_pad',
  trampoline: 'jump_pad',
  hazard: 'hazard',
  lava: 'hazard',
  killbrick: 'hazard',
  spawn: 'spawn',
  spawnpoint: 'spawn',
  spawnlocation: 'spawn',
  agent: 'agent',
  npc: 'agent',
  character: 'agent',
  model: 'model',
  folder: 'folder',
  terrain: 'terrain',
  constraint: 'constraint',
  joint: 'constraint',
  particle: 'particle',
  emitter: 'particle',
  particleemitter: 'particle',
  proximityprompt: 'proximity_prompt',
  billboardgui: 'billboard_gui',
  surfacegui: 'surface_gui',
  highlight: 'highlight',
  script: 'script',
  serverscript: 'script',
  localscript: 'local_script',
  modulescript: 'module_script',
  remoteevent: 'remote_event',
  remotefunction: 'remote_function',
  bindableevent: 'bindable_event',
  tool: 'tool',
  seat: 'seat',
  vehicleseat: 'vehicle_seat',
  backpack: 'folder'
};

/** Maps `Instance.new("JumpPad")` style names onto Studio object types. */
export function resolveLuaClass(className: string): StudioObjectType {
  const key = String(className ?? '')
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  return CLASS_ALIASES[key] ?? 'block';
}

export function buildNodeDef(spec: NodeSpawnSpec, id: string): StudioObject {
  const defaults = OBJECT_TYPE_DEFAULTS[spec.type];
  const position: RuntimeVec3 = {
    x: spec.position?.x ?? 0,
    y: spec.position?.y ?? defaults.defaultScale.y / 2,
    z: spec.position?.z ?? 0
  };
  return {
    id,
    name: spec.name?.trim() || `${defaults.label.replace(/\s+/g, '')}_${id.slice(-4)}`,
    type: spec.type,
    position,
    rotation: {
      x: spec.rotation?.x ?? 0,
      y: spec.rotation?.y ?? 0,
      z: spec.rotation?.z ?? 0
    },
    scale: {
      x: spec.scale?.x ?? defaults.defaultScale.x,
      y: spec.scale?.y ?? defaults.defaultScale.y,
      z: spec.scale?.z ?? defaults.defaultScale.z
    },
    color: spec.color ?? defaults.defaultColor,
    material: spec.material ?? 'plastic',
    anchored: spec.anchored ?? true,
    canCollide: spec.canCollide ?? true,
    ...(spec.canQuery !== undefined ? { canQuery: spec.canQuery } : {}),
    ...(spec.canTouch !== undefined ? { canTouch: spec.canTouch } : {}),
    ...(spec.castShadow !== undefined ? { castShadow: spec.castShadow } : {}),
    ...(spec.visible !== undefined ? { visible: spec.visible } : {}),
    ...(spec.locked !== undefined ? { locked: spec.locked } : {}),
    ...(spec.transparency !== undefined ? { transparency: spec.transparency } : {}),
    ...(spec.reflectance !== undefined ? { reflectance: spec.reflectance } : {}),
    ...(spec.friction !== undefined ? { friction: spec.friction } : {}),
    ...(spec.elasticity !== undefined ? { elasticity: spec.elasticity } : {}),
    ...(spec.materialTexture !== undefined ? { materialTexture: spec.materialTexture } : {}),
    ...(spec.textureUrl !== undefined ? { textureUrl: spec.textureUrl } : {}),
    ...(spec.textureAccessId !== undefined ? { textureAccessId: spec.textureAccessId } : {}),
    ...(spec.normalTextureUrl !== undefined ? { normalTextureUrl: spec.normalTextureUrl } : {}),
    ...(spec.normalTextureAccessId !== undefined ? { normalTextureAccessId: spec.normalTextureAccessId } : {}),
    ...(spec.roughnessTextureUrl !== undefined ? { roughnessTextureUrl: spec.roughnessTextureUrl } : {}),
    ...(spec.roughnessTextureAccessId !== undefined ? { roughnessTextureAccessId: spec.roughnessTextureAccessId } : {}),
    ...(spec.metalnessTextureUrl !== undefined ? { metalnessTextureUrl: spec.metalnessTextureUrl } : {}),
    ...(spec.metalnessTextureAccessId !== undefined ? { metalnessTextureAccessId: spec.metalnessTextureAccessId } : {}),
    ...(spec.aoTextureUrl !== undefined ? { aoTextureUrl: spec.aoTextureUrl } : {}),
    ...(spec.aoTextureAccessId !== undefined ? { aoTextureAccessId: spec.aoTextureAccessId } : {}),
    ...(spec.serviceId !== undefined ? { serviceId: spec.serviceId } : {}),
    ...(spec.neutral !== undefined ? { neutral: spec.neutral } : {}),
    ...(spec.spawnZone !== undefined ? { spawnZone: spec.spawnZone } : {}),
    ...(spec.attributes ? { attributes: { ...spec.attributes } } : {}),
    ...(spec.tags ? { tags: [...spec.tags] } : {}),
    parentId: spec.parentId ?? null,
    luaScript: spec.script
  };
}

/** Derives the collider for a node, mirroring the behaviour of the Studio playtest rules. */
export function buildNodeBody(def: StudioObject): RigidBody | null {
  return buildPartRigidBody(def, 'raw');
}

/** Builds the runtime node for a Studio object, ready to be added to a scene. */
export function buildLiveNode(def: StudioObject): LiveNode {
  const mesh = buildObjectMesh(def);
  const body = buildNodeBody(def);
  const node = new LiveNode(def, mesh, body);
  if (def.type === 'model' && def.assetUrl) mountModel(mesh, def.assetUrl, { animation: def.modelAnimation });
  if ((def.serviceId ?? 'workspace') !== 'workspace') {
    node.mesh.visible = false;
  }
  return node;
}
