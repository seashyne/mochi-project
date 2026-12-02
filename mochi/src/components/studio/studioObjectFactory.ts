// Factory and naming helpers for new Studio objects created from Explorer, Ribbon, or Commands.
import { OBJECT_TYPE_DEFAULTS, type StudioObject, type StudioObjectType } from '../../engine/studio/types';
import { AUTO_SCRIPTED_TYPES } from '../../engine/studio/scriptTargetHelpers';
import { createTerrainData } from '../../engine/studio/terrainCodec';
import { DEFAULT_CONSTRAINT, DEFAULT_PARTICLE } from '../../engine/studio/advancedTypes';
import { DEFAULT_SOUND } from '../../engine/studio/soundTypes';
import { DEFAULT_LIGHT } from '../../engine/studio/lightTypes';
import { DEFAULT_CHARACTER_RIG } from '../../engine/studio/rigTypes';

const OBJECT_NAME_PREFIX: Partial<Record<StudioObjectType, string>> = {
  script: 'Script',
  local_script: 'LocalScript',
  module_script: 'ModuleScript',
  remote_event: 'RemoteEvent',
  remote_function: 'RemoteFunction',
  bindable_event: 'BindableEvent',
  proximity_prompt: 'ProximityPrompt',
  billboard_gui: 'BillboardGui',
  surface_gui: 'SurfaceGui',
  vehicle_seat: 'VehicleSeat',
  jump_pad: 'JumpPad',
  corner_wedge: 'CornerWedge'
};

const NON_SPATIAL_TYPES = new Set<StudioObjectType>([
  'terrain',
  'folder',
  'script',
  'local_script',
  'module_script',
  'remote_event',
  'remote_function',
  'bindable_event',
  'highlight',
  'billboard_gui',
  'surface_gui',
  'proximity_prompt'
]);

export function createStudioObjectInstance(
  type: StudioObjectType,
  id: string,
  count: number,
  preset?: Partial<StudioObject>
): StudioObject {
  const def = OBJECT_TYPE_DEFAULTS[type];
  const prefix = OBJECT_NAME_PREFIX[type] ?? `${type.charAt(0).toUpperCase()}${type.slice(1)}`;
  const baseObj: StudioObject = {
    id,
    name: `${prefix}_${count}`,
    type,
    position: NON_SPATIAL_TYPES.has(type)
      ? { x: 0, y: 0, z: 0 }
      : { x: (Math.random() - 0.5) * 6, y: def.defaultScale.y / 2, z: (Math.random() - 0.5) * 6 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...def.defaultScale },
    color: def.defaultColor,
    material: 'plastic',
    anchored: true,
    canCollide: true,
    luaScript: AUTO_SCRIPTED_TYPES.has(type) ? def.defaultScript : undefined,
    ...(type === 'terrain' ? { terrain: createTerrainData(24, 24) } : {}),
    ...(type === 'constraint' ? { constraint: { ...DEFAULT_CONSTRAINT } } : {}),
    ...(type === 'particle' ? { particle: { ...DEFAULT_PARTICLE } } : {}),
    ...(type === 'sound' ? { sound: { ...DEFAULT_SOUND }, canCollide: false } : {}),
    ...(type === 'light' ? { light: { ...DEFAULT_LIGHT }, canCollide: false } : {}),
    ...(type === 'agent' ? { rig: { ...DEFAULT_CHARACTER_RIG } } : {})
  };
  return preset ? { ...baseObj, ...preset, id } : baseObj;
}
