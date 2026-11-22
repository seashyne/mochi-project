// Serializers and CSS gradient builders for UIGradient ColorSequence / NumberSequence values.
// Accepts Lua ColorSequence.new/NumberSequence.new tables, Color3 values, or stop strings.

import { readProp } from '../runtime/types';

function clamp01(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function color3ToRgb(color: unknown): string {
  if (typeof color === 'string') return color.trim() || '#ffffff';
  if (!color || typeof color !== 'object') return '#ffffff';
  const r = Math.round(clamp01(readProp(color, 'r') ?? readProp(color, 'R'), 1) * 255);
  const g = Math.round(clamp01(readProp(color, 'g') ?? readProp(color, 'G'), 1) * 255);
  const b = Math.round(clamp01(readProp(color, 'b') ?? readProp(color, 'B'), 1) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function readKeypoints(raw: unknown): unknown[] {
  const kp = readProp(raw, 'Keypoints') ?? readProp(raw, 'keypoints');
  if (!kp || typeof kp !== 'object') return [];
  if (Array.isArray(kp)) return kp;
  const out: unknown[] = [];
  for (let i = 1; ; i += 1) {
    const item = readProp(kp, String(i));
    if (item === undefined || item === null) break;
    out.push(item);
  }
  return out;
}

/** Converts a Lua ColorSequence, Color3, or raw stop string into a storable string. */
export function serializeColorSequence(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value !== 'object') return String(value);

  const keypoints = readKeypoints(value);
  if (keypoints.length > 0) {
    return keypoints
      .map((item) => {
        const t = Math.round(clamp01(readProp(item, 'Time') ?? readProp(item, 'time'), 0) * 100);
        const col = color3ToRgb(readProp(item, 'Value') ?? readProp(item, 'value'));
        return `${col} ${t}%`;
      })
      .join(', ');
  }

  if (readProp(value, 'r') !== undefined || readProp(value, 'R') !== undefined) {
    const col = color3ToRgb(value);
    return `${col} 0%, ${col} 100%`;
  }
  return '';
}

/** Converts a Lua NumberSequence, number, or raw string into `"t:v, ..."` stops. */
export function serializeTransparencySequence(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) {
    const v = clamp01(value, 0);
    return `0:${v}, 1:${v}`;
  }
  if (typeof value !== 'object') return '';

  const keypoints = readKeypoints(value);
  if (keypoints.length > 0) {
    return keypoints
      .map((item) => {
        const t = clamp01(readProp(item, 'Time') ?? readProp(item, 'time'), 0);
        const v = clamp01(readProp(item, 'Value') ?? readProp(item, 'value'), 0);
        return `${t}:${v}`;
      })
      .join(', ');
  }
  return '';
}

function parseColorStopToken(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (/^(rgb|rgba|hsl|hsla|#[0-9a-f]{3,8})/i.test(trimmed)) return trimmed;
  const parts = trimmed.split(/\s+/);
  // Format: "<time> <#hex|color>"
  if (parts.length === 2 && !Number.isNaN(Number(parts[0]))) {
    const pct = Math.round(clamp01(Number(parts[0]), 0) * 100);
    return `${parts[1]} ${pct}%`;
  }
  // Format: "<time> <r> <g> <b>" or "<r> <g> <b>" in 0..1
  if (parts.length === 4 && parts.every((p) => !Number.isNaN(Number(p)))) {
    const pct = Math.round(clamp01(Number(parts[0]), 0) * 100);
    const r = Math.round(clamp01(Number(parts[1]), 0) * 255);
    const g = Math.round(clamp01(Number(parts[2]), 0) * 255);
    const b = Math.round(clamp01(Number(parts[3]), 0) * 255);
    return `rgb(${r}, ${g}, ${b}) ${pct}%`;
  }
  if (parts.length === 3 && parts.every((p) => !Number.isNaN(Number(p)))) {
    const r = Math.round(clamp01(Number(parts[0]), 0) * 255);
    const g = Math.round(clamp01(Number(parts[1]), 0) * 255);
    const b = Math.round(clamp01(Number(parts[2]), 0) * 255);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return trimmed;
}

/** Builds a CSS `linear-gradient(...)` for UIGradient. Source API 0 deg = left-to-right = CSS 90 deg. */
export function colorSequenceToLinearGradient(raw: string, rotationDeg = 0): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^linear-gradient\(/i.test(trimmed)) return trimmed;
  const deg = (Number.isFinite(rotationDeg) ? rotationDeg : 0) + 90;
  // Split commas outside parentheses (so `rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%` splits cleanly).
  const tokens = trimmed.split(/,(?![^(]*\))/).map(parseColorStopToken).filter(Boolean) as string[];
  if (tokens.length === 0) return undefined;
  if (tokens.length === 1) return `linear-gradient(${deg}deg, ${tokens[0]}, ${tokens[0]})`;
  return `linear-gradient(${deg}deg, ${tokens.join(', ')})`;
}

/** Builds a CSS mask gradient from a UIGradient TransparencySequence (`"0:0, 1:1"`). */
export function transparencySequenceToMask(raw: string, rotationDeg = 0): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const deg = (Number.isFinite(rotationDeg) ? rotationDeg : 0) + 90;
  const stops: string[] = [];
  for (const part of trimmed.split(',')) {
    const [tRaw, vRaw] = part.trim().split(/[:\s]+/);
    const t = Number(tRaw);
    const v = Number(vRaw);
    if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
    const alpha = Math.round((1 - clamp01(v, 0)) * 1000) / 1000;
    const pct = Math.round(clamp01(t, 0) * 100);
    stops.push(`rgba(0, 0, 0, ${alpha}) ${pct}%`);
  }
  if (stops.length === 0) return undefined;
  if (stops.length === 1) return `linear-gradient(${deg}deg, ${stops[0]}, ${stops[0]})`;
  return `linear-gradient(${deg}deg, ${stops.join(', ')})`;
}
