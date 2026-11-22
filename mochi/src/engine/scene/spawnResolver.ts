// Multi-SpawnLocation collection and zone/neutral spawn resolution.

import type { StudioObject, StudioVec3 } from '../studio/types';

export interface SpawnPointEntry {
  id: string;
  name: string;
  position: StudioVec3;
  neutral: boolean;
  zone: string | null;
}

export interface ResolveSpawnOptions {
  zone?: string | null;
  /** Deterministic or custom RNG returning [0, 1); defaults to Math.random. */
  rng?: () => number;
}

export const FALLBACK_SPAWN: StudioVec3 = { x: 0, y: 1.0, z: 0 };

export function computeSpawnStandPosition(obj: Pick<StudioObject, 'position' | 'scale'>): StudioVec3 {
  return {
    x: obj.position.x,
    y: obj.position.y + Math.abs(obj.scale.y) / 2 + 1.0,
    z: obj.position.z
  };
}

export function collectSpawnPoints(objects: StudioObject[]): SpawnPointEntry[] {
  const result: SpawnPointEntry[] = [];
  for (const obj of objects) {
    if (obj.type !== 'spawn') continue;
    const rawZone = typeof obj.spawnZone === 'string' && obj.spawnZone.trim()
      ? obj.spawnZone.trim()
      : typeof obj.attributes?.zone === 'string' && obj.attributes.zone.trim()
        ? obj.attributes.zone.trim()
        : null;
    result.push({
      id: obj.id,
      name: obj.name,
      position: computeSpawnStandPosition(obj),
      neutral: obj.neutral !== false,
      zone: rawZone
    });
  }
  return result;
}

function pickFrom(entries: SpawnPointEntry[], rng: () => number): SpawnPointEntry {
  if (entries.length === 1) return entries[0];
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999, raw)) : 0;
  return entries[Math.floor(clamped * entries.length)];
}

/**
 * Resolves a spawn coordinate from a list of SpawnLocations:
 * 1. When `zone` is supplied, picks among spawns matching that zone (case-insensitive).
 * 2. Otherwise (or if no zone match exists), picks among `neutral` spawns.
 * 3. Falls back to any spawn, or `FALLBACK_SPAWN` if none exist.
 */
export function resolveSpawnPoint(
  spawns: SpawnPointEntry[],
  options: ResolveSpawnOptions = {}
): StudioVec3 {
  if (spawns.length === 0) return { ...FALLBACK_SPAWN };
  const rng = options.rng ?? Math.random;
  const wantedZone = typeof options.zone === 'string' ? options.zone.trim().toLowerCase() : '';
  if (wantedZone) {
    const zoneMatches = spawns.filter((s) => s.zone?.toLowerCase() === wantedZone);
    if (zoneMatches.length > 0) return { ...pickFrom(zoneMatches, rng).position };
  }
  const neutralMatches = spawns.filter((s) => s.neutral);
  if (neutralMatches.length > 0) return { ...pickFrom(neutralMatches, rng).position };
  return { ...pickFrom(spawns, rng).position };
}
