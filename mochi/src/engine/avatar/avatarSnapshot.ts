// Cached procedural studio-lit avatar bust portrait renderer (SSR-safe fallback).
// Renders real head, torso, left/right arms, back silhouette, hair, hat, face, and shirt accents.

import type { UserAvatar } from '../../api/types';
import { DEFAULT_AVATAR_COLORS } from './avatarBuilder';

const snapshotCache = new Map<string, string>();
const MAX_CACHE = 256;

function sanitizeHex(hex: string | undefined, fallback: string): string {
  return hex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex) ? hex : fallback;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const BACKDROPS: Array<[string, string, string]> = [
  ['#151923', '#1e293b', '#3b82f6'],
  ['#151b24', '#1d2d3a', '#10b981'],
  ['#1d1724', '#2c1f38', '#a855f7'],
  ['#1e1918', '#33241f', '#f97316'],
  ['#181c26', '#252b3b', '#60a5fa']
];

function renderFaceMarkup(faceId?: string): string {
  if (faceId?.includes('visor')) {
    return '<rect x="21" y="24" width="22" height="6" rx="3" fill="#0ea5e9"/><rect x="23" y="25" width="9" height="2" rx="1" fill="#e0f2fe" opacity="0.75"/>';
  }
  if (faceId?.includes('shades')) {
    return '<rect x="20" y="24" width="11" height="6" rx="2" fill="#0f172a"/><rect x="33" y="24" width="11" height="6" rx="2" fill="#0f172a"/><rect x="30" y="25.5" width="4" height="2" fill="#334155"/><rect x="22" y="25" width="4" height="1.5" rx="0.75" fill="#94a3b8" opacity="0.5"/>';
  }
  // Friendly classic expressive eyes + subtle smile
  return '<rect x="25" y="25" width="3.5" height="5" rx="1.75" fill="#18181b"/><rect x="35.5" y="25" width="3.5" height="5" rx="1.75" fill="#18181b"/><circle cx="26.1" cy="26.2" r="0.9" fill="#ffffff" opacity="0.8"/><circle cx="36.6" cy="26.2" r="0.9" fill="#ffffff" opacity="0.8"/><path d="M27.5 33.5 Q32 37 36.5 33.5" fill="none" stroke="#18181b" stroke-width="1.8" stroke-linecap="round"/>';
}

function renderHatMarkup(hatId?: string): string {
  if (!hatId) return '';
  if (hatId.includes('crown')) {
    return '<path d="M19 20 L22 10 L28 15 L32 8 L36 15 L42 10 L45 20 Z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1"/>';
  }
  if (hatId.includes('halo')) {
    return '<ellipse cx="32" cy="9" rx="12" ry="3.2" fill="none" stroke="#facc15" stroke-width="2.5"/>';
  }
  if (hatId.includes('horn')) {
    return '<path d="M19 18 L15 8 L25 15 Z M45 18 L49 8 L39 15 Z" fill="#ef4444"/>';
  }
  return '<path d="M18 19 C18 9 46 9 46 19 Z" fill="#38bdf8"/><rect x="16" y="17" width="32" height="4.5" rx="2.25" fill="#0284c7"/>';
}

export const EXPLORER_FRINGE = 'M18 29Q13 24 16 18Q14 11 23 10Q24 5 31 7L29 4Q34 4 35 7Q42 3 39 8Q48 8 48 15Q53 21 46 29L44 21Q40 21 38 17Q35 22 31 21L32 18Q28 22 24 21L24 20L20 23Z';
export const EXPLORER_PINS = 'M41 17L44 16M42 19L45 18';

function renderHairMarkup(hairId?: string): string {
  if (!hairId) return '';
  if (hairId.includes('ponytail')) {
    return '<path d="M18 22 Q32 7 46 22 L46 17 Q32 6 18 17 Z" fill="#9333ea"/><path d="M44 19 Q52 24 49 36" fill="none" stroke="#7e22ce" stroke-width="5" stroke-linecap="round"/>';
  }
  if (hairId.includes('afro')) {
    return '<circle cx="32" cy="18" r="14" fill="#1f2937"/>';
  }
  return '<path d="M17 22 L21 12 L27 16 L32 9 L37 16 L43 12 L47 22 L45 18 L19 18 Z" fill="#0ea5e9"/>';
}

function renderBackMarkup(backId?: string): string {
  if (!backId) return '';
  if (backId.includes('wing')) {
    return '<path d="M16 44 L4 34 L7 48 L16 52 Z M48 44 L60 34 L57 48 L48 52 Z" fill="#e2e8f0" opacity="0.88"/>';
  }
  if (backId.includes('katana')) {
    return '<line x1="15" y1="30" x2="49" y2="58" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/><line x1="49" y1="30" x2="15" y2="58" stroke="#94a3b8" stroke-width="3" stroke-linecap="round"/>';
  }
  return '<rect x="14" y="40" width="36" height="18" rx="6" fill="#334155"/>';
}

export function buildAvatarSnapshotSvg(
  seedName: string,
  avatar?: Partial<UserAvatar> | null
): string {
  const key = [
    seedName,
    avatar?.headColor ?? '',
    avatar?.torsoColor ?? '',
    avatar?.leftArmColor ?? '',
    avatar?.rightArmColor ?? '',
    avatar?.hatId ?? '',
    avatar?.hairId ?? '',
    avatar?.faceId ?? '',
    avatar?.backId ?? '',
    avatar?.shirtId ?? '',
    avatar?.skinId, avatar?.headDecalId, avatar?.partIds?.head, avatar?.partIds?.torso, avatar?.waistId
  ].join(':');
  const cached = snapshotCache.get(key);
  if (cached) return cached;

  const head = sanitizeHex(avatar?.headColor, DEFAULT_AVATAR_COLORS.headColor);
  const torso = sanitizeHex(avatar?.torsoColor, DEFAULT_AVATAR_COLORS.torsoColor);
  const leftArm = sanitizeHex(avatar?.leftArmColor, head);
  const rightArm = sanitizeHex(avatar?.rightArmColor, head);
  const [bgA, bgB, glow] = BACKDROPS[hashSeed(seedName || 'mochi') % BACKDROPS.length];
  const gid = `g${hashSeed(key).toString(36).slice(0, 6)}`;

  const hair = !avatar?.hairId && !avatar?.hatId && !avatar?.skinId && !avatar?.headDecalId && !avatar?.partIds?.head;
  const jacket = !avatar?.shirtId && !avatar?.skinId && !avatar?.partIds?.torso && !avatar?.waistId;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="${gid}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgA}"/><stop offset="100%" stop-color="${bgB}"/></linearGradient>
      <radialGradient id="${gid}r" cx="50%" cy="32%" r="58%"><stop offset="0%" stop-color="${glow}" stop-opacity="0.34"/><stop offset="100%" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${gid}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="100%" stop-color="#000000" stop-opacity="0.26"/></linearGradient>
    </defs>
    <rect width="64" height="64" rx="14" fill="url(#${gid}b)"/>
    <rect width="64" height="64" rx="14" fill="url(#${gid}r)"/>
    ${renderBackMarkup(avatar?.backId)}
    <rect x="8" y="45" width="11" height="22" rx="4" fill="${leftArm}" stroke="#00000028" stroke-width="1"/>
    <rect x="45" y="45" width="11" height="22" rx="4" fill="${rightArm}" stroke="#00000028" stroke-width="1"/>
    <rect x="17" y="42" width="30" height="25" rx="6" fill="${torso}" stroke="#00000028" stroke-width="1"/>
    <rect x="17" y="42" width="30" height="25" rx="6" fill="url(#${gid}s)"/>
    ${avatar?.shirtId ? '<rect x="28" y="42" width="8" height="24" rx="2" fill="#ffffff" opacity="0.2"/>' : ''}
    <rect x="27" y="38" width="10" height="6" rx="2" fill="${head}" opacity="0.88"/>
    ${jacket ? `<rect x="8" y="44" width="11" height="17" rx="4" fill="${torso}"/>
    <rect x="45" y="44" width="11" height="17" rx="4" fill="${torso}"/>
    <path d="M32 44V64" stroke="#fff7de" stroke-width="1.5"/>
    ${avatar?.backId ? '' : '<path d="M22 44L19 62M42 44L45 62" stroke="#553040" stroke-width="3"/>'}
    <circle cx="38" cy="52" r="3" fill="#143b47" stroke="#fff7de"/>
    <path d="M37 54L39 50" stroke="#ffb438" stroke-width="1.4"/>
    <path d="M21 42H43M27 43L23 51" stroke="#ff6535" stroke-width="6" stroke-linecap="round"/>` : ''}
    <rect x="19" y="16" width="26" height="24" rx="7" fill="${head}" stroke="#ffffff38" stroke-width="1.2"/>
    <rect x="19" y="16" width="26" height="24" rx="7" fill="url(#${gid}s)"/>
    ${renderFaceMarkup(avatar?.faceId)}
    ${hair ? `<path d="${EXPLORER_FRINGE}" fill="#562e36"/><path d="${EXPLORER_PINS}" stroke="#ffb438" stroke-linecap="round"/>` : renderHairMarkup(avatar?.hairId)}
    ${renderHatMarkup(avatar?.hatId)}
  </svg>`;

  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  if (snapshotCache.size >= MAX_CACHE) {
    const first = snapshotCache.keys().next().value;
    if (first !== undefined) snapshotCache.delete(first);
  }
  snapshotCache.set(key, uri);
  return uri;
}
