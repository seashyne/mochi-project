// Sanitizes M21/M23 object properties (transparency, query/shadow flags, spawn metadata,
// attributes, tags, and attached world UI/VFX component defs) during manifest parsing.

import type { StudioObject } from '../studio/types';
import type { CsgSerializedMesh } from '../studio/partGeometries';
import {
  normalizeBillboardGui,
  normalizeHighlight,
  normalizeProximityPrompt,
  normalizeSurfaceGui
} from '../studio/advancedTypes';
import { normalizeLight } from '../studio/lightTypes';
import { normalizeSound } from '../studio/soundTypes';
import { normalizeCharacterRig } from '../studio/rigTypes';

const MAX_CSG_FLOATS = 150_000;

function sanitizeCsgMesh(raw: unknown): CsgSerializedMesh | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.positions) || !Array.isArray(rec.normals)) return undefined;
  if (rec.positions.length < 9 || rec.positions.length % 9 !== 0 || rec.positions.length > MAX_CSG_FLOATS) {
    return undefined;
  }
  if (rec.normals.length !== rec.positions.length) return undefined;
  const positions: number[] = new Array(rec.positions.length);
  const normals: number[] = new Array(rec.normals.length);
  for (let i = 0; i < rec.positions.length; i++) {
    const p = rec.positions[i];
    const n = rec.normals[i];
    if (typeof p !== 'number' || !Number.isFinite(p) || typeof n !== 'number' || !Number.isFinite(n)) {
      return undefined;
    }
    positions[i] = p;
    normals[i] = n;
  }
  const op = rec.op === 'subtract' ? 'subtract' : 'union';
  return { positions, normals, op };
}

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

function sanitizeClampedVec3(
  raw: unknown,
  min: number,
  max: number
): { x: number; y: number; z: number } | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.x !== 'number' || !Number.isFinite(rec.x) ||
    typeof rec.y !== 'number' || !Number.isFinite(rec.y) ||
    typeof rec.z !== 'number' || !Number.isFinite(rec.z)
  ) {
    return undefined;
  }
  return {
    x: Math.max(min, Math.min(max, rec.x)),
    y: Math.max(min, Math.min(max, rec.y)),
    z: Math.max(min, Math.min(max, rec.z))
  };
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
  const gripOffset = sanitizeClampedVec3(rec.gripOffset, -5, 5);
  const gripRotation = sanitizeClampedVec3(rec.gripRotation, -Math.PI * 2, Math.PI * 2);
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
  const reflectance =
    typeof rec.reflectance === 'number' && Number.isFinite(rec.reflectance)
      ? Math.max(0, Math.min(1, rec.reflectance))
      : undefined;
  const friction =
    typeof rec.friction === 'number' && Number.isFinite(rec.friction)
      ? Math.max(0, Math.min(2, rec.friction))
      : undefined;
  const elasticity =
    typeof rec.elasticity === 'number' && Number.isFinite(rec.elasticity)
      ? Math.max(0, Math.min(1, rec.elasticity))
      : undefined;
  const csgMesh = sanitizeCsgMesh(rec.csgMesh);
  return {
    ...(transparency !== undefined ? { transparency } : {}),
    ...(typeof rec.canQuery === 'boolean' ? { canQuery: rec.canQuery } : {}),
    ...(typeof rec.canTouch === 'boolean' ? { canTouch: rec.canTouch } : {}),
    ...(typeof rec.locked === 'boolean' ? { locked: rec.locked } : {}),
    ...(typeof rec.castShadow === 'boolean' ? { castShadow: rec.castShadow } : {}),
    ...(reflectance !== undefined ? { reflectance } : {}),
    ...(friction !== undefined ? { friction } : {}),
    ...(elasticity !== undefined ? { elasticity } : {}),
    ...(csgMesh ? { csgMesh } : {}),
    ...(typeof rec.neutral === 'boolean' ? { neutral: rec.neutral } : {}),
    ...(spawnZone ? { spawnZone } : {}),
    ...(attributes ? { attributes } : {}),
    ...(tags ? { tags } : {}),
    ...(toolTip !== undefined ? { toolTip } : {}),
    ...(typeof rec.canBeDropped === 'boolean' ? { canBeDropped: rec.canBeDropped } : {}),
    ...(typeof rec.requiresHandle === 'boolean' ? { requiresHandle: rec.requiresHandle } : {}),
    ...(gripOffset ? { gripOffset } : {}),
    ...(gripRotation ? { gripRotation } : {}),
    ...(maxSpeed !== undefined ? { maxSpeed } : {}),
    ...(torque !== undefined ? { torque } : {}),
    ...(turnSpeed !== undefined ? { turnSpeed } : {}),
    ...(typeof rec.seatDisabled === 'boolean' ? { seatDisabled: rec.seatDisabled } : {}),
    ...(rec.light && typeof rec.light === 'object' ? { light: normalizeLight(rec.light) } : {}),
    ...(rec.sound && typeof rec.sound === 'object' ? { sound: normalizeSound(rec.sound) } : {}),
    ...(rec.rig && typeof rec.rig === 'object' ? { rig: normalizeCharacterRig(rec.rig) } : {}),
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
