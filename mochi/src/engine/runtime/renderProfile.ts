// Canonical render profile shared by the published Player runtime and Studio Playtest.
//
// Both surfaces read the same `useGameSettingsStore`, so a creator's quality,
// shadow and bloom choices must resolve identically in the editor and in the
// shipped game. This module owns the one formula; the two adapters only supply
// the effective quality level and their live renderer targets.

import { DEFAULT_RENDER_BUDGET } from '../scene/renderBudget';

export interface RenderProfileSettings {
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
}

export interface CoreRenderProfile {
  effectiveLevel: number;
  pixelRatio: number;
  shadows: boolean;
  bloom: boolean;
  bloomIntensity: number;
  farPlane: number;
  maxDrawCalls: number;
  maxTriangles: number;
}

/** Render scale per quality level 1..10. */
export const QUALITY_SCALE_TABLE = [0.6, 0.7, 0.8, 0.9, 1.0, 1.15, 1.35, 1.55, 1.8, 2.0] as const;

export function clampQualityLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(10, Math.round(level)));
}

export function computeCoreRenderProfile(
  rawLevel: number,
  settings: RenderProfileSettings,
  devicePixelRatio = 1
): CoreRenderProfile {
  const effectiveLevel = clampQualityLevel(rawLevel);
  const clampedDpr = Math.max(1, Math.min(2, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1));
  const targetRatio = QUALITY_SCALE_TABLE[effectiveLevel - 1] ?? 1.0;
  const pixelRatio = Number((effectiveLevel <= 5 ? targetRatio : Math.min(clampedDpr, targetRatio)).toFixed(2));
  const shadows = Boolean(settings.shadowsEnabled) && effectiveLevel >= 4;
  const bloom = Boolean(settings.bloomEnabled) && effectiveLevel >= 5;

  return {
    effectiveLevel,
    pixelRatio,
    shadows,
    bloom,
    bloomIntensity: bloom ? Number((0.2 + (effectiveLevel - 4) * 0.06).toFixed(2)) : 0,
    farPlane: 250 + effectiveLevel * 95,
    // The same budget on both surfaces: a tighter playtest-only budget silently
    // throttled bloom in the editor for scenes that bloom fine when published.
    maxDrawCalls: DEFAULT_RENDER_BUDGET.maxDrawCalls,
    maxTriangles: DEFAULT_RENDER_BUDGET.maxTriangles
  };
}
