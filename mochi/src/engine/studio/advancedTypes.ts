// Advanced authoring contracts: voxel terrain, physics constraints, particle emitters, world UI.
// Kept separate from types.ts so each module stays within the SRP line ceiling.

import type { VolumeFields } from './terrainVolumeData';
import type { TerrainBrushOptions } from './terrainBrushOptions';
import type { TerrainStreamingConfig } from './terrainStreamingTypes';
export type { TerrainStreamingConfig, TerrainStreamingStats } from './terrainStreamingTypes';
export { DEFAULT_TERRAIN_STREAMING, normalizeTerrainStreaming } from './terrainStreamingTypes';

export type TerrainMaterialId =
  | 'grass' | 'rock' | 'sand' | 'snow' | 'mud' | 'lava' | 'water'
  | 'dirt' | 'asphalt' | 'ice' | 'basalt';

export type TerrainBiomeId =
  | 'hills' | 'flat' | 'island' | 'river' | 'lake' | 'mountains' | 'dunes' | 'cavern';

export const TERRAIN_MATERIALS: TerrainMaterialId[] = [
  'grass', 'rock', 'sand', 'snow', 'mud', 'lava', 'water',
  'dirt', 'asphalt', 'ice', 'basalt'
];

export const TERRAIN_MATERIAL_COLORS: Record<TerrainMaterialId, string> = {
  grass: '#4f9a4a', rock: '#7b7f88', sand: '#d9bd7a', snow: '#e8f1f7',
  mud: '#6b5137', lava: '#e2542a', water: '#2f7fc1', dirt: '#8b5a2b',
  asphalt: '#3b3f46', ice: '#99d9ea', basalt: '#2b2d34'
};

export const TERRAIN_MAX_WIDTH = 64;
export const TERRAIN_MAX_DEPTH = 64;
export const TERRAIN_MAX_HEIGHT = 32;

/** heights/materials/caveFloors/caveCeilings are RLE strings: "value*count" pairs. */
export interface TerrainData extends VolumeFields {
  width: number; depth: number; cellSize: number; voxelHeight: number;
  heights: string; materials: string;
  waterLevel?: number; waterWaveSpeed?: number; waterWaveHeight?: number;
  caveFloors?: string; caveCeilings?: string;
  streaming?: TerrainStreamingConfig;
}

export type TerrainTool = 'raise' | 'lower' | 'smooth' | 'flatten' | 'paint' | 'erase' | 'cave' | 'water';

export const TERRAIN_TOOLS: TerrainTool[] = ['raise', 'lower', 'smooth', 'flatten', 'paint', 'erase', 'cave', 'water'];

export interface TerrainBrush extends TerrainBrushOptions {
  /** Editor-only layer filter, never serialized in terrain data. */
  targetId?: string;
  tool: TerrainTool;
  radius: number;
  strength: number;
  material: TerrainMaterialId;
  flattenHeight: number;
}

export const DEFAULT_TERRAIN_BRUSH: TerrainBrush = {
  tool: 'raise',
  radius: 3,
  strength: 1,
  material: 'grass',
  flattenHeight: 2
};

export type ConstraintKind = 'weld' | 'hinge' | 'spring' | 'rope' | 'rod';

export const CONSTRAINT_KINDS: ConstraintKind[] = [
  'weld', 'hinge', 'spring', 'rope', 'rod'
];

export interface ConstraintDef {
  kind: ConstraintKind;
  attachment0: string;
  attachment1: string;
  stiffness: number;
  damping: number;
  restLength: number;
  axis: { x: number; y: number; z: number };
}

export const DEFAULT_CONSTRAINT: ConstraintDef = {
  kind: 'weld',
  attachment0: '',
  attachment1: '',
  stiffness: 0.6,
  damping: 0.15,
  restLength: 4,
  axis: { x: 0, y: 1, z: 0 }
};

export type ParticleShape = 'spark' | 'smoke' | 'droplet';
export type ParticleBlending = 'additive' | 'normal';

export interface ParticleDef {
  rate: number; lifetime: number; speed: number; spread: number; size: number;
  color: string; endColor?: string; gravity: number; shape: ParticleShape;
  opacity?: number; blending?: ParticleBlending; enabled: boolean;
}

export const DEFAULT_PARTICLE: ParticleDef = {
  rate: 24, lifetime: 1.6, speed: 3, spread: 0.6, size: 0.18,
  color: '#ffb347', gravity: -2.5, shape: 'spark', opacity: 0.9, blending: 'additive', enabled: true
};

export type SurfaceFace = 'Front' | 'Back' | 'Left' | 'Right' | 'Top' | 'Bottom';
export type HighlightDepthMode = 'AlwaysOnTop' | 'Occluded';

export interface ProximityPromptDef {
  enabled: boolean;
  objectText: string;
  actionText: string;
  maxDistance: number;
  holdDuration: number;
  keyboardKeyCode: string;
  requiresLineOfSight: boolean;
}

export const DEFAULT_PROXIMITY_PROMPT: ProximityPromptDef = {
  enabled: true,
  objectText: 'Object',
  actionText: 'Interact',
  maxDistance: 10,
  holdDuration: 0,
  keyboardKeyCode: 'KeyE',
  requiresLineOfSight: false
};

export interface BillboardGuiDef {
  enabled: boolean;
  size: [number, number];
  studsOffset: [number, number, number];
  maxDistance: number;
  alwaysOnTop: boolean;
  text?: string;
}

export const DEFAULT_BILLBOARD_GUI: BillboardGuiDef = {
  enabled: true,
  size: [200, 50],
  studsOffset: [0, 2, 0],
  maxDistance: 100,
  alwaysOnTop: true
};

export interface SurfaceGuiDef {
  enabled: boolean;
  face: SurfaceFace;
  canvasSize: [number, number];
  pixelsPerStud: number;
  text?: string;
  backgroundColor?: string;
  textColor?: string;
}

export const DEFAULT_SURFACE_GUI: SurfaceGuiDef = {
  enabled: true,
  face: 'Front',
  canvasSize: [500, 500],
  pixelsPerStud: 50
};

export interface HighlightDef {
  enabled: boolean;
  fillColor: string;
  outlineColor: string;
  fillTransparency: number;
  outlineTransparency: number;
  depthMode: HighlightDepthMode;
  adorneeId?: string;
}

export const DEFAULT_HIGHLIGHT: HighlightDef = {
  enabled: true,
  fillColor: '#ff0000',
  outlineColor: '#ffffff',
  fillTransparency: 0.5,
  outlineTransparency: 0,
  depthMode: 'AlwaysOnTop'
};

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

export function normalizeConstraint(raw: unknown): ConstraintDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const kind = CONSTRAINT_KINDS.includes(rec.kind as ConstraintKind)
    ? (rec.kind as ConstraintKind)
    : 'weld';
  const axis = (rec.axis ?? {}) as Record<string, unknown>;
  return {
    kind,
    attachment0: typeof rec.attachment0 === 'string' ? rec.attachment0.slice(0, 128) : '',
    attachment1: typeof rec.attachment1 === 'string' ? rec.attachment1.slice(0, 128) : '',
    stiffness: clampNumber(rec.stiffness, 0, 1, DEFAULT_CONSTRAINT.stiffness),
    damping: clampNumber(rec.damping, 0, 1, DEFAULT_CONSTRAINT.damping),
    restLength: clampNumber(rec.restLength, 0, 512, DEFAULT_CONSTRAINT.restLength),
    axis: {
      x: clampNumber(axis.x, -1, 1, 0),
      y: clampNumber(axis.y, -1, 1, 1),
      z: clampNumber(axis.z, -1, 1, 0)
    }
  };
}

export function normalizeParticle(raw: unknown): ParticleDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PARTICLE };
  const rec = raw as Record<string, unknown>;
  const shape = rec.shape === 'smoke' || rec.shape === 'droplet' ? rec.shape : 'spark';
  const hex = (v: unknown, fb: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);
  return {
    rate: clampNumber(rec.rate, 0, 400, DEFAULT_PARTICLE.rate),
    lifetime: clampNumber(rec.lifetime, 0.1, 20, DEFAULT_PARTICLE.lifetime),
    speed: clampNumber(rec.speed, 0, 100, DEFAULT_PARTICLE.speed),
    spread: clampNumber(rec.spread, 0, 4, DEFAULT_PARTICLE.spread),
    size: clampNumber(rec.size, 0.01, 4, DEFAULT_PARTICLE.size),
    color: hex(rec.color, DEFAULT_PARTICLE.color),
    ...(typeof rec.endColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rec.endColor) ? { endColor: rec.endColor } : {}),
    gravity: clampNumber(rec.gravity, -100, 100, DEFAULT_PARTICLE.gravity),
    shape,
    opacity: clampNumber(rec.opacity, 0.05, 1, shape === 'spark' ? 0.9 : 0.55),
    blending: rec.blending === 'normal' || rec.blending === 'additive'
      ? rec.blending
      : (shape === 'spark' ? 'additive' : 'normal'),
    enabled: rec.enabled !== false
  };
}

const VALID_FACES = new Set<SurfaceFace>(['Front', 'Back', 'Left', 'Right', 'Top', 'Bottom']);

export function normalizeProximityPrompt(raw: unknown): ProximityPromptDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROXIMITY_PROMPT };
  const rec = raw as Record<string, unknown>;
  return {
    enabled: rec.enabled !== false,
    objectText: typeof rec.objectText === 'string' ? rec.objectText.slice(0, 64) : DEFAULT_PROXIMITY_PROMPT.objectText,
    actionText: typeof rec.actionText === 'string' ? rec.actionText.slice(0, 64) : DEFAULT_PROXIMITY_PROMPT.actionText,
    maxDistance: clampNumber(rec.maxDistance, 0, 100, DEFAULT_PROXIMITY_PROMPT.maxDistance),
    holdDuration: clampNumber(rec.holdDuration, 0, 10, DEFAULT_PROXIMITY_PROMPT.holdDuration),
    keyboardKeyCode: typeof rec.keyboardKeyCode === 'string' && rec.keyboardKeyCode.trim()
      ? rec.keyboardKeyCode.trim().slice(0, 24)
      : DEFAULT_PROXIMITY_PROMPT.keyboardKeyCode,
    requiresLineOfSight: rec.requiresLineOfSight === true
  };
}

export function normalizeBillboardGui(raw: unknown): BillboardGuiDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_BILLBOARD_GUI };
  const rec = raw as Record<string, unknown>;
  const size = Array.isArray(rec.size) ? rec.size as [number, number] : DEFAULT_BILLBOARD_GUI.size;
  const offset = Array.isArray(rec.studsOffset) ? rec.studsOffset as [number, number, number] : DEFAULT_BILLBOARD_GUI.studsOffset;
  return {
    enabled: rec.enabled !== false,
    size: [clampNumber(size[0], 0, 2000, 200), clampNumber(size[1], 0, 2000, 50)],
    studsOffset: [clampNumber(offset[0], -100, 100, 0), clampNumber(offset[1], -100, 100, 0), clampNumber(offset[2], -100, 100, 0)],
    maxDistance: clampNumber(rec.maxDistance, 1, 1000, DEFAULT_BILLBOARD_GUI.maxDistance),
    alwaysOnTop: rec.alwaysOnTop !== false,
    ...(typeof rec.text === 'string' ? { text: rec.text.slice(0, 256) } : {})
  };
}

export function normalizeSurfaceGui(raw: unknown): SurfaceGuiDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SURFACE_GUI };
  const rec = raw as Record<string, unknown>;
  const size = Array.isArray(rec.canvasSize) ? rec.canvasSize as [number, number] : DEFAULT_SURFACE_GUI.canvasSize;
  const face = VALID_FACES.has(rec.face as SurfaceFace) ? (rec.face as SurfaceFace) : DEFAULT_SURFACE_GUI.face;
  return {
    enabled: rec.enabled !== false,
    face,
    canvasSize: [clampNumber(size[0], 16, 2048, 500), clampNumber(size[1], 16, 2048, 500)],
    pixelsPerStud: clampNumber(rec.pixelsPerStud, 1, 500, DEFAULT_SURFACE_GUI.pixelsPerStud),
    ...(typeof rec.text === 'string' ? { text: rec.text.slice(0, 512) } : {}),
    ...(typeof rec.backgroundColor === 'string' ? { backgroundColor: rec.backgroundColor } : {}),
    ...(typeof rec.textColor === 'string' ? { textColor: rec.textColor } : {})
  };
}

export function normalizeHighlight(raw: unknown): HighlightDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_HIGHLIGHT };
  const rec = raw as Record<string, unknown>;
  return {
    enabled: rec.enabled !== false,
    fillColor: typeof rec.fillColor === 'string' ? rec.fillColor : DEFAULT_HIGHLIGHT.fillColor,
    outlineColor: typeof rec.outlineColor === 'string' ? rec.outlineColor : DEFAULT_HIGHLIGHT.outlineColor,
    fillTransparency: clampNumber(rec.fillTransparency, 0, 1, DEFAULT_HIGHLIGHT.fillTransparency),
    outlineTransparency: clampNumber(rec.outlineTransparency, 0, 1, DEFAULT_HIGHLIGHT.outlineTransparency),
    depthMode: rec.depthMode === 'Occluded' ? 'Occluded' : 'AlwaysOnTop',
    ...(typeof rec.adorneeId === 'string' && rec.adorneeId.trim() ? { adorneeId: rec.adorneeId.trim() } : {})
  };
}

