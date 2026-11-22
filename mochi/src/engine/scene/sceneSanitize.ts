// Sanitizes M21/M23 object properties (transparency, query/shadow flags, spawn metadata,
// attributes, tags, and attached world UI/VFX component defs) during manifest parsing.

import type { StudioObject } from '../studio/types';
import {
  normalizeBillboardGui,
  normalizeHighlight,
  normalizeProximityPrompt,
  normalizeSurfaceGui
} from '../studio/advancedTypes';

function sanitizeAttributes(raw: unknown): Record<string, string | number | boolean> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      out[key] = value;
      count += 1;
      if (count >= 64) break;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeTags(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const tag = item.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 32) break;
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeExtendedObjectFields(rec: Record<string, unknown>): Partial<StudioObject> {
  const transparency =
    typeof rec.transparency === 'number' && Number.isFinite(rec.transparency)
      ? Math.max(0, Math.min(1, rec.transparency))
      : undefined;
  const spawnZone = typeof rec.spawnZone === 'string' && rec.spawnZone.trim() ? rec.spawnZone.trim() : undefined;
  const attributes = sanitizeAttributes(rec.attributes);
  const tags = sanitizeTags(rec.tags);
  const toolTip = typeof rec.toolTip === 'string' && rec.toolTip.trim() ? rec.toolTip.slice(0, 120) : undefined;
  const rawGrip = rec.gripOffset as Record<string, unknown> | undefined;
  const gripOffset =
    rawGrip &&
    typeof rawGrip.x === 'number' && Number.isFinite(rawGrip.x) &&
    typeof rawGrip.y === 'number' && Number.isFinite(rawGrip.y) &&
    typeof rawGrip.z === 'number' && Number.isFinite(rawGrip.z)
      ? {
          x: Math.max(-5, Math.min(5, rawGrip.x)),
          y: Math.max(-5, Math.min(5, rawGrip.y)),
          z: Math.max(-5, Math.min(5, rawGrip.z))
        }
      : undefined;
  const maxSpeed =
    typeof rec.maxSpeed === 'number' && Number.isFinite(rec.maxSpeed)
      ? Math.max(0, Math.min(200, rec.maxSpeed))
      : undefined;
  const torque =
    typeof rec.torque === 'number' && Number.isFinite(rec.torque)
      ? Math.max(0, Math.min(100, rec.torque))
      : undefined;
  const turnSpeed =
    typeof rec.turnSpeed === 'number' && Number.isFinite(rec.turnSpeed)
      ? Math.max(0, Math.min(20, rec.turnSpeed))
      : undefined;
  return {
    ...(transparency !== undefined ? { transparency } : {}),
    ...(typeof rec.canQuery === 'boolean' ? { canQuery: rec.canQuery } : {}),
    ...(typeof rec.castShadow === 'boolean' ? { castShadow: rec.castShadow } : {}),
    ...(typeof rec.neutral === 'boolean' ? { neutral: rec.neutral } : {}),
    ...(spawnZone ? { spawnZone } : {}),
    ...(attributes ? { attributes } : {}),
    ...(tags ? { tags } : {}),
    ...(toolTip !== undefined ? { toolTip } : {}),
    ...(typeof rec.canBeDropped === 'boolean' ? { canBeDropped: rec.canBeDropped } : {}),
    ...(typeof rec.requiresHandle === 'boolean' ? { requiresHandle: rec.requiresHandle } : {}),
    ...(gripOffset ? { gripOffset } : {}),
    ...(maxSpeed !== undefined ? { maxSpeed } : {}),
    ...(torque !== undefined ? { torque } : {}),
    ...(turnSpeed !== undefined ? { turnSpeed } : {}),
    ...(typeof rec.seatDisabled === 'boolean' ? { seatDisabled: rec.seatDisabled } : {}),
    ...(rec.proximityPrompt && typeof rec.proximityPrompt === 'object'
      ? { proximityPrompt: normalizeProximityPrompt(rec.proximityPrompt) }
      : {}),
    ...(rec.billboardGui && typeof rec.billboardGui === 'object'
      ? { billboardGui: normalizeBillboardGui(rec.billboardGui) }
      : {}),
    ...(rec.surfaceGui && typeof rec.surfaceGui === 'object'
      ? { surfaceGui: normalizeSurfaceGui(rec.surfaceGui) }
      : {}),
    ...(rec.highlight && typeof rec.highlight === 'object'
      ? { highlight: normalizeHighlight(rec.highlight) }
      : {})
  };
}
