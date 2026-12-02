// Studio command bar execution, UV2 lightmap baker orchestration, and
// multi-select batch property updates.

import { bakeLightmapAtlasAsync, type LightmapChart } from '../../engine/rendering/lightmapBaker';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { environmentPatchForClockTime } from '../../engine/environment/timeOfDay';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';
import type { TerrainBiomeId, TerrainData, TerrainMaterialId } from '../../engine/studio/advancedTypes';
import { createTerrainData } from '../../engine/studio/terrainCodec';
import { fillTerrainMaterial, generateTerrainBiome, sampleTerrainWorld } from '../../engine/studio/terrainBiomesAndWater';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import { isTauri } from '../../native/tauriBridge';
import {
  exportStudioProjectFile,
  importStudioProjectFile,
  parseStudioArchiveJson,
  type LogFn,
  type StudioArchivePayload
} from './studioArchiveIo';

export {
  exportStudioProjectFile,
  importStudioProjectFile,
  parseStudioArchiveJson,
  type LogFn,
  type StudioArchivePayload
};

const BATCHABLE_KEYS = new Set<keyof StudioObject>([
  'color', 'material', 'transparency', 'visible', 'castShadow', 'anchored',
  'canCollide', 'canQuery', 'canTouch', 'locked', 'reflectance', 'friction', 'elasticity',
  'tags', 'materialTexture', 'textureAccessId', 'textureUrl',
  'normalTextureAccessId', 'normalTextureUrl', 'roughnessTextureAccessId', 'roughnessTextureUrl',
  'metalnessTextureAccessId', 'metalnessTextureUrl', 'aoTextureAccessId', 'aoTextureUrl'
]);

const INSERT_ALIASES: Record<string, StudioObjectType> = {
  block: 'block', part: 'block', cube: 'block',
  sphere: 'sphere', ball: 'sphere',
  cylinder: 'cylinder',
  wedge: 'ramp', ramp: 'ramp',
  cornerwedge: 'corner_wedge', corner_wedge: 'corner_wedge',
  truss: 'truss', ladder: 'truss',
  platform: 'platform',
  coin: 'coin',
  jumppad: 'jump_pad', jump_pad: 'jump_pad',
  hazard: 'hazard',
  spawn: 'spawn', spawnlocation: 'spawn',
  agent: 'agent', npc: 'agent', dummy: 'agent', rig: 'agent',
  terrain: 'terrain',
  joint: 'constraint', constraint: 'constraint',
  emitter: 'particle', particle: 'particle', particleemitter: 'particle',
  sound: 'sound', audio: 'sound', sfx: 'sound',
  light: 'light', pointlight: 'light', spotlight: 'light', lamp: 'light',
  folder: 'folder',
  model: 'model',
  tool: 'tool',
  seat: 'seat',
  vehicleseat: 'vehicle_seat', vehicle_seat: 'vehicle_seat',
  script: 'script',
  localscript: 'local_script', local_script: 'local_script',
  modulescript: 'module_script', module_script: 'module_script',
  remoteevent: 'remote_event', remote_event: 'remote_event',
  remotefunction: 'remote_function', remote_function: 'remote_function',
  bindableevent: 'bindable_event', bindable_event: 'bindable_event',
  proximityprompt: 'proximity_prompt', proximity_prompt: 'proximity_prompt',
  billboardgui: 'billboard_gui', billboard_gui: 'billboard_gui',
  surfacegui: 'surface_gui', surface_gui: 'surface_gui',
  highlight: 'highlight'
};

export function applyBatchOrSingleObjectUpdate(
  selectedIds: string[],
  targetId: string,
  updates: Partial<StudioObject>,
  updateObject: (id: string, patch: Partial<StudioObject>) => void
): void {
  const keys = Object.keys(updates) as (keyof StudioObject)[];
  const isBatchable =
    selectedIds.length > 1 &&
    selectedIds.includes(targetId) &&
    keys.length > 0 &&
    keys.every((k) => BATCHABLE_KEYS.has(k));

  if (isBatchable) {
    for (const id of selectedIds) updateObject(id, updates);
  } else {
    updateObject(targetId, updates);
  }
}

export function buildShellTerrainActions(
  doc: StudioDocumentApi,
  isSculpting: boolean,
  onToggleSculpting: () => void
) {
  const activeTerrainObj =
    (doc.selectedObject?.type === 'terrain' ? doc.selectedObject : null) ??
    doc.objects.find((o) => o.type === 'terrain') ??
    null;

  const ensureAndMutate = (mutate: (prev: TerrainData) => TerrainData) => {
    const nextTerrain = mutate(activeTerrainObj?.terrain ?? createTerrainData(24, 24));
    const terrainPos = activeTerrainObj?.position ?? { x: 0, y: 0, z: 0 };
    if (activeTerrainObj) {
      doc.updateObject(activeTerrainObj.id, { terrain: nextTerrain });
    } else {
      doc.addObject('terrain', { name: 'Terrain', position: terrainPos, terrain: nextTerrain });
    }
    const probeObj: StudioObject = activeTerrainObj
      ? { ...activeTerrainObj, terrain: nextTerrain }
      : {
          id: 'probe', name: 'Terrain', type: 'terrain',
          position: terrainPos, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
          color: '#4f9a4a', terrain: nextTerrain
        };
    for (const obj of doc.objects) {
      if (obj.type !== 'spawn') continue;
      const sample = sampleTerrainWorld(probeObj, obj.position.x, obj.position.z);
      if (sample.inBounds && obj.position.y < sample.groundY) {
        doc.updateObject(obj.id, {
          position: { x: obj.position.x, y: sample.groundY + 0.1, z: obj.position.z }
        });
      }
    }
  };

  return {
    waterLevel: activeTerrainObj?.terrain?.waterLevel ?? 0,
    handleToggleSculpting: () => {
      if (!isSculpting && !activeTerrainObj) {
        doc.addObject('terrain', { name: 'Terrain', position: { x: 0, y: 0, z: 0 }, terrain: createTerrainData(24, 24) });
      }
      onToggleSculpting();
    },
    handleWaterLevelChange: (waterLevel: number) => ensureAndMutate((prev) => ({ ...prev, waterLevel })),
    handleGenerateBiome: (biome: TerrainBiomeId) =>
      ensureAndMutate((prev) => generateTerrainBiome(biome, prev.width, prev.depth, prev.cellSize, prev.voxelHeight)),
    handleFillMaterial: (material: TerrainMaterialId) => ensureAndMutate((prev) => fillTerrainMaterial(prev, material))
  };
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [1, 1, 1];
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) return [1, 1, 1];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export async function runStudioLightmapBake(params: {
  objects: StudioObject[];
  environment: EnvironmentState;
  log: LogFn;
}): Promise<{ texelsBaked: number; packedCount: number; utilization: number } | null> {
  const { objects, environment, log } = params;
  const bakeable = objects.filter((o) =>
    ['block', 'platform', 'ramp', 'cylinder', 'sphere', 'spawn'].includes(o.type)
  );
  if (bakeable.length === 0) {
    log('warn', 'Lightmap', 'No static geometry parts found to bake');
    return null;
  }

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const charts: LightmapChart[] = bakeable.map((o) => {
    const sx = Math.max(0.5, o.scale.x);
    const sy = Math.max(0.2, o.scale.y);
    const sz = Math.max(0.5, o.scale.z);
    return {
      width: Math.min(32, Math.max(4, Math.round(sx * 2))),
      height: Math.min(32, Math.max(4, Math.round(sz * 2))),
      origin: {
        x: o.position.x - sx * 0.5,
        y: o.position.y + sy * 0.5,
        z: o.position.z - sz * 0.5
      },
      uAxis: { x: sx, y: 0, z: 0 },
      vAxis: { x: 0, y: 0, z: sz },
      normal: { x: 0, y: 1, z: 0 }
    };
  });

  const occluders = bakeable
    .filter((o) => o.castShadow !== false)
    .map((o) => ({
      min: {
        x: o.position.x - o.scale.x * 0.5,
        y: o.position.y - o.scale.y * 0.5,
        z: o.position.z - o.scale.z * 0.5
      },
      max: {
        x: o.position.x + o.scale.x * 0.5,
        y: o.position.y + o.scale.y * 0.5,
        z: o.position.z + o.scale.z * 0.5
      }
    }));

  const az = (environment.sunAzimuth * Math.PI) / 180;
  const el = (environment.sunElevation * Math.PI) / 180;
  const sunDirection = {
    x: Math.sin(az) * Math.cos(el),
    y: Math.max(0.05, Math.sin(el)),
    z: Math.cos(az) * Math.cos(el)
  };
  const ambRgb = hexToRgb01(environment.ambientColor);
  const ambScale = environment.ambientIntensity * environment.brightness * 0.5;

  const result = await bakeLightmapAtlasAsync(
    charts,
    occluders,
    {
      sunDirection,
      sunColor: [environment.brightness, environment.brightness * 0.96, environment.brightness * 0.9],
      ambientColor: [ambRgb[0] * ambScale, ambRgb[1] * ambScale, ambRgb[2] * ambScale],
      aoSamples: 16,
      aoRadius: 8
    },
    { atlasSize: 128, padding: 1 }
  );

  const elapsed = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1);
  const utilPct = (result.utilization * 100).toFixed(1);
  const mode = isTauri() ? 'Native Rust Rayon' : 'Rust WASM';
  log(
    'success',
    'Lightmap',
    `Baked UV2 lightmap (${mode}): ${result.texelsBaked} texels across ${result.packedCount}/${charts.length} charts (${utilPct}% atlas, ${elapsed} ms)`
  );
  return {
    texelsBaked: result.texelsBaked,
    packedCount: result.packedCount,
    utilization: result.utilization
  };
}

export interface StudioCommandContext {
  onPlay: () => void;
  onStop: () => void;
  onSave: () => void;
  onPublish: () => void;
  onClearLogs: () => void;
  onSelectAll: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteSelection: () => void;
  onDuplicateSelection: () => void;
  onAddObject: (type: StudioObjectType) => string;
  onBakeLightmap: () => void;
  onExportProject: () => void;
  onImportProject: () => void;
  onEnvironmentChange: (patch: Partial<EnvironmentState>) => void;
  onRunLua: (code: string) => Promise<void>;
  log: LogFn;
}

export function executeStudioCommand(rawCommand: string, ctx: StudioCommandContext): void {
  const trimmed = rawCommand.trim();
  if (!trimmed) return;
  const normalized = trimmed.toLowerCase();

  if (normalized === 'play' || normalized === 'test') { ctx.onPlay(); return; }
  if (normalized === 'stop') { ctx.onStop(); return; }
  if (normalized === 'save') { ctx.onSave(); return; }
  if (normalized === 'publish') { ctx.onPublish(); return; }
  if (normalized === 'clear' || normalized === 'cls') { ctx.onClearLogs(); return; }
  if (normalized === 'select all') { ctx.onSelectAll(); return; }
  if (normalized === 'undo') { ctx.onUndo(); return; }
  if (normalized === 'redo') { ctx.onRedo(); return; }
  if (normalized === 'delete' || normalized === 'del') { ctx.onDeleteSelection(); return; }
  if (normalized === 'duplicate' || normalized === 'dup') { ctx.onDuplicateSelection(); return; }
  if (normalized === 'bake' || normalized === 'bake lightmap') { ctx.onBakeLightmap(); return; }
  if (normalized === 'export') { ctx.onExportProject(); return; }
  if (normalized === 'import') { ctx.onImportProject(); return; }

  const insertMatch = normalized.match(/^(?:insert|add)\s+([a-z_]+)$/);
  if (insertMatch) {
    const kind = INSERT_ALIASES[insertMatch[1]];
    if (kind) {
      const id = ctx.onAddObject(kind);
      ctx.log('success', 'Command', `Inserted ${kind} (${id})`);
      return;
    }
  }

  const timeMatch = normalized.match(/^(?:time|clock)\s+(\d+(?:\.\d+)?)$/);
  if (timeMatch) {
    const hours = Number(timeMatch[1]);
    ctx.onEnvironmentChange(environmentPatchForClockTime(hours));
    ctx.log('info', 'Lighting', `Set ClockTime to ${hours}h`);
    return;
  }

  ctx.log('info', 'Command', `> ${trimmed}`);
  void ctx.onRunLua(trimmed);
}
