// Categorized, searchable catalog of all placeable Explorer object classes with service recommendations.
import type { StudioServiceId } from '@/engine/studio/services';
import type { StudioObjectType } from '@/engine/studio/types';

export type InsertCategoryId =
  | 'all'
  | 'parts'
  | 'gameplay'
  | 'scripting'
  | 'fx'
  | 'ui'
  | 'containers';

export interface InsertObjectEntry {
  type: StudioObjectType;
  label: string;
  className: string;
  category: Exclude<InsertCategoryId, 'all'>;
  description: string;
  keywords: string;
}

export const INSERT_CATEGORIES: { id: InsertCategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'parts', label: 'Parts' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'scripting', label: 'Scripts & Net' },
  { id: 'fx', label: 'Lights & FX' },
  { id: 'ui', label: 'UI & Prompt' },
  { id: 'containers', label: 'Containers' }
];

export const INSERT_OBJECT_CATALOG: InsertObjectEntry[] = [
  // Containers & Structure
  { type: 'folder', label: 'Folder', className: 'Folder', category: 'containers', description: 'Organize objects and scripts into clean groups', keywords: 'group container organize' },
  { type: 'model', label: 'Model', className: 'Model', category: 'containers', description: '3D assembly container with unified pivot', keywords: 'model group assembly prefab' },
  { type: 'constraint', label: 'Constraint / Joint', className: 'Constraint', category: 'containers', description: 'Physical weld, hinge, spring or rope between parts', keywords: 'weld hinge joint rope physics' },

  // Scripting & Networking
  { type: 'script', label: 'Script', className: 'Script', category: 'scripting', description: 'Executable Lua script running in game world or ServerScriptService', keywords: 'lua code server script run' },
  { type: 'local_script', label: 'LocalScript', className: 'LocalScript', category: 'scripting', description: 'Client-side script for input, camera, and player UI', keywords: 'client local lua hud camera input' },
  { type: 'module_script', label: 'ModuleScript', className: 'ModuleScript', category: 'scripting', description: 'Reusable Lua library loaded via require()', keywords: 'library require shared module' },
  { type: 'remote_event', label: 'RemoteEvent', className: 'RemoteEvent', category: 'scripting', description: 'One-way client <-> server network event channel', keywords: 'network net event fire' },
  { type: 'remote_function', label: 'RemoteFunction', className: 'RemoteFunction', category: 'scripting', description: 'Two-way invoke/response network call', keywords: 'network rpc invoke callback' },
  { type: 'bindable_event', label: 'BindableEvent', className: 'BindableEvent', category: 'scripting', description: 'In-process event signal between scripts', keywords: 'signal event bindable local' },

  // Parts & World
  { type: 'block', label: 'Part (Block)', className: 'Part', category: 'parts', description: 'Standard brick / rectangular 3D block', keywords: 'brick box cube solid' },
  { type: 'sphere', label: 'Sphere', className: 'Part', category: 'parts', description: 'Round ball primitive part', keywords: 'ball orb round circle' },
  { type: 'cylinder', label: 'Cylinder', className: 'Part', category: 'parts', description: 'Column or pillar primitive part', keywords: 'pillar tube column pipe' },
  { type: 'ramp', label: 'Wedge / Ramp', className: 'WedgePart', category: 'parts', description: 'Sloped wedge rising cleanly for stairs or ramps', keywords: 'slope stairs angle triangle' },
  { type: 'corner_wedge', label: 'Corner Wedge', className: 'CornerWedgePart', category: 'parts', description: 'Triangular corner roof / bevel wedge part', keywords: 'corner roof bevel slope' },
  { type: 'truss', label: 'Truss Ladder', className: 'TrussPart', category: 'parts', description: 'Climbable structural beam / ladder frame', keywords: 'climb ladder scaffold frame' },
  { type: 'platform', label: 'Platform', className: 'Part', category: 'parts', description: 'Thin movable ledge / sky platform', keywords: 'ledge elevator moving floor' },
  { type: 'terrain', label: 'Terrain Volume', className: 'Terrain', category: 'parts', description: 'Sculptable voxel landscape and water volume', keywords: 'ground map voxel hills water' },

  // Gameplay & Interactive
  { type: 'spawn', label: 'SpawnLocation', className: 'SpawnLocation', category: 'gameplay', description: 'Player spawn pad and checkpoint marker', keywords: 'checkpoint start player origin' },
  { type: 'tool', label: 'Tool', className: 'Tool', category: 'gameplay', description: 'Equippable backpack item held in hand', keywords: 'item weapon gear backpack equip' },
  { type: 'seat', label: 'Seat', className: 'Seat', category: 'gameplay', description: 'Chair / bench trigger players can sit in', keywords: 'chair bench sit' },
  { type: 'vehicle_seat', label: 'VehicleSeat', className: 'VehicleSeat', category: 'gameplay', description: 'Drivable seat with WASD throttle and steering', keywords: 'car drive vehicle wheel' },
  { type: 'agent', label: 'NPC / Rig', className: 'Model', category: 'gameplay', description: 'Humanoid NPC character controlled by Lua or pathfinding', keywords: 'npc humanoid bot character dummy' },
  { type: 'coin', label: 'Coin Pickup', className: 'Part', category: 'gameplay', description: 'Animated score collectible with touch trigger', keywords: 'collectible star gem score pickup' },
  { type: 'jump_pad', label: 'Jump Pad', className: 'Part', category: 'gameplay', description: 'Impulse launcher pad boosting upward velocity', keywords: 'bounce trampoline boost launch' },
  { type: 'hazard', label: 'Hazard / KillBrick', className: 'Part', category: 'gameplay', description: 'Touch hazard that respawns the player', keywords: 'lava kill brick trap damage' },

  // Lights, Audio & FX
  { type: 'light', label: 'PointLight / SpotLight', className: 'Light', category: 'fx', description: 'Dynamic 3D point or spotlight emitter', keywords: 'lamp glow bulb shadow spotlight' },
  { type: 'particle', label: 'ParticleEmitter', className: 'ParticleEmitter', category: 'fx', description: 'Sparks, smoke, fire or magic particle FX', keywords: 'vfx smoke fire magic sparkle' },
  { type: 'sound', label: 'Sound 3D', className: 'Sound', category: 'fx', description: 'Spatial 3D audio track or SFX player', keywords: 'audio music sfx volume' },
  { type: 'highlight', label: 'Highlight', className: 'Highlight', category: 'fx', description: 'Glowing outline and fill overlay on parent object', keywords: 'outline glow xray rim' },

  // UI & Prompts
  { type: 'proximity_prompt', label: 'ProximityPrompt', className: 'ProximityPrompt', category: 'ui', description: 'Interactive [E] prompt when player walks near', keywords: 'interact key e prompt trigger' },
  { type: 'billboard_gui', label: 'BillboardGui', className: 'BillboardGui', category: 'ui', description: 'World-space floating name tag or health bar', keywords: 'hud nametag tag float label' },
  { type: 'surface_gui', label: 'SurfaceGui', className: 'SurfaceGui', category: 'ui', description: 'Crisp UI display attached to a part face', keywords: 'screen monitor sign wall board' }
];

const SERVICE_RECOMMENDED: Record<StudioServiceId, StudioObjectType[]> = {
  workspace: ['block', 'model', 'folder', 'script', 'spawn', 'light', 'proximity_prompt'],
  players: ['script', 'local_script', 'folder'],
  lighting: ['highlight', 'light', 'folder'],
  sky: ['folder'],
  atmosphere: ['folder'],
  materialservice: ['folder', 'block'],
  replicatedfirst: ['local_script', 'module_script', 'folder'],
  replicatedstorage: ['remote_event', 'remote_function', 'bindable_event', 'module_script', 'folder', 'model'],
  serverscriptservice: ['script', 'module_script', 'folder'],
  serverstorage: ['model', 'folder', 'tool', 'module_script', 'block'],
  startergui: ['billboard_gui', 'surface_gui', 'local_script', 'folder'],
  starterpack: ['tool', 'local_script', 'script', 'folder'],
  starterplayer: ['local_script', 'script', 'module_script', 'folder'],
  soundservice: ['sound', 'folder', 'local_script'],
  testservice: ['script', 'module_script', 'folder']
};

export function getRecommendedTypes(serviceId: StudioServiceId, parentType?: StudioObjectType): StudioObjectType[] {
  if (parentType === 'block' || parentType === 'platform' || parentType === 'sphere' || parentType === 'cylinder' || parentType === 'ramp') {
    return ['script', 'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight', 'light', 'particle', 'sound', 'folder'];
  }
  if (parentType === 'model' || parentType === 'folder') {
    return ['block', 'script', 'local_script', 'module_script', 'folder', 'model', 'proximity_prompt', 'light'];
  }
  if (parentType === 'tool') {
    return ['block', 'local_script', 'script', 'sound', 'particle', 'highlight'];
  }
  return SERVICE_RECOMMENDED[serviceId] ?? ['folder', 'script', 'block'];
}
