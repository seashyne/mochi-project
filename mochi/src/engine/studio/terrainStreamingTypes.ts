// Open-world multi-chunk terrain streaming configuration and runtime stats.
// Pure data contract shared by StudioScene, PlaytestRuntime, and the Terrain inspector.

import type { TerrainBiomeId } from './advancedTypes';

export interface TerrainStreamingConfig {
  enabled: boolean;
  seed: number;
  chunkSize: number;
  loadRadius: number;
  lodDistance: number;
  biome: TerrainBiomeId;
  maxActiveChunks: number;
}

export interface TerrainStreamingStats {
  loadedChunks: number;
  nearChunks: number;
  lodChunks: number;
  activePhysicsBodies: number;
  centerChunk: [number, number];
}

export const DEFAULT_TERRAIN_STREAMING: TerrainStreamingConfig = {
  enabled: false,
  seed: 1337,
  chunkSize: 16,
  loadRadius: 2,
  lodDistance: 1,
  biome: 'hills',
  maxActiveChunks: 49
};

const VALID_BIOMES = new Set<TerrainBiomeId>([
  'hills', 'flat', 'island', 'river', 'lake', 'mountains', 'dunes', 'cavern'
]);

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeTerrainStreaming(raw: unknown): TerrainStreamingConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TERRAIN_STREAMING };
  const rec = raw as Record<string, unknown>;
  const biome = VALID_BIOMES.has(rec.biome as TerrainBiomeId)
    ? (rec.biome as TerrainBiomeId)
    : DEFAULT_TERRAIN_STREAMING.biome;
  const loadRadius = clampInt(rec.loadRadius, 1, 5, DEFAULT_TERRAIN_STREAMING.loadRadius);
  const lodDistance = clampInt(rec.lodDistance, 0, loadRadius, Math.min(1, loadRadius));
  return {
    enabled: rec.enabled === true,
    seed: clampInt(rec.seed, 1, 999_999, DEFAULT_TERRAIN_STREAMING.seed),
    chunkSize: clampInt(rec.chunkSize, 8, 32, DEFAULT_TERRAIN_STREAMING.chunkSize),
    loadRadius,
    lodDistance,
    biome,
    maxActiveChunks: clampInt(rec.maxActiveChunks, 9, 121, (loadRadius * 2 + 1) ** 2)
  };
}
