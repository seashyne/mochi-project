// 3D Spatial Sound object schema and normalization for Mochi Studio & Runtime.

import type { AudioBusName } from '../runtime/audioBus';
import { clampNumber } from './advancedTypes';

export interface SoundDef {
  soundId: string;
  audioUrl?: string;
  bus: AudioBusName;
  volume: number;
  looped: boolean;
  loopIntervalSec: number;
  playOnStart: boolean;
  spatial: boolean;
  maxDistance: number;
}

export const STUDIO_SOUND_PRESETS: string[] = [
  'coin_pickup',
  'jump_boost',
  'checkpoint',
  'victory',
  'swoosh',
  'click',
  'ui_pop',
  'hazard_hit'
];

export const DEFAULT_SOUND: SoundDef = {
  soundId: 'coin_pickup',
  bus: 'sfx',
  volume: 0.75,
  looped: false,
  loopIntervalSec: 3.0,
  playOnStart: true,
  spatial: true,
  maxDistance: 36
};

const VALID_BUSES = new Set<AudioBusName>(['sfx', 'music', 'ambient', 'ui']);

export function normalizeSound(raw: unknown): SoundDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SOUND };
  const rec = raw as Record<string, unknown>;
  const bus = VALID_BUSES.has(rec.bus as AudioBusName) ? (rec.bus as AudioBusName) : DEFAULT_SOUND.bus;
  return {
    soundId: typeof rec.soundId === 'string' && rec.soundId.trim() ? rec.soundId.trim().slice(0, 64) : DEFAULT_SOUND.soundId,
    ...(typeof rec.audioUrl === 'string' && rec.audioUrl.trim() ? { audioUrl: rec.audioUrl.trim().slice(0, 512) } : {}),
    bus,
    volume: clampNumber(rec.volume, 0, 1, DEFAULT_SOUND.volume),
    looped: rec.looped === true,
    loopIntervalSec: clampNumber(rec.loopIntervalSec, 0.25, 60, DEFAULT_SOUND.loopIntervalSec),
    playOnStart: rec.playOnStart !== false,
    spatial: rec.spatial !== false,
    maxDistance: clampNumber(rec.maxDistance, 2, 200, DEFAULT_SOUND.maxDistance)
  };
}
