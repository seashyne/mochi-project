// Cached procedural 3D-styled avatar headshot/bust renderer for friend cards & rosters (M31).

import type { UserAvatar } from '../../api/types';
import { DEFAULT_AVATAR_COLORS } from './avatarBuilder';

const snapshotCache = new Map<string, string>();

function sanitizeHex(hex: string | undefined, fallback: string): string {
  return hex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex) ? hex : fallback;
}

export function buildAvatarSnapshotSvg(
  seedName: string,
  avatar?: Partial<UserAvatar> | null
): string {
  const key = `${seedName}:${avatar?.headColor ?? ''}:${avatar?.torsoColor ?? ''}:${avatar?.hatId ?? ''}:${avatar?.hairId ?? ''}:${avatar?.faceId ?? ''}`;
  const cached = snapshotCache.get(key);
  if (cached) return cached;

  const head = sanitizeHex(avatar?.headColor, DEFAULT_AVATAR_COLORS.headColor);
  const torso = sanitizeHex(avatar?.torsoColor, DEFAULT_AVATAR_COLORS.torsoColor);
  const hatAccent = avatar?.hatId?.includes('crown') ? '#fbbf24' : avatar?.hatId?.includes('halo') ? '#a3e635' : avatar?.hatId ? '#38bdf8' : '';
  const hairAccent = avatar?.hairId?.includes('ponytail') ? '#a855f7' : avatar?.hairId?.includes('afro') ? '#1f2937' : avatar?.hairId ? '#0ea5e9' : '';
  const hasShades = Boolean(avatar?.faceId?.includes('shades'));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>
    <rect width="64" height="64" rx="14" fill="url(#bg)"/>
    <path d="M12 64 C12 47 52 47 52 64 Z" fill="${torso}"/>
    <rect x="20" y="18" width="24" height="24" rx="6" fill="${head}" stroke="#ffffff33" stroke-width="1.5"/>
    ${hairAccent ? `<path d="M19 23 Q32 10 45 23 L45 18 Q32 8 19 18 Z" fill="${hairAccent}"/>` : ''}
    ${hatAccent ? `<rect x="18" y="11" width="28" height="7" rx="3.5" fill="${hatAccent}"/>` : ''}
    <rect x="23" y="25" width="18" height="5" rx="2.5" fill="${hasShades ? '#0f172a' : '#00e5ff'}"/>
  </svg>`;

  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  snapshotCache.set(key, uri);
  return uri;
}
