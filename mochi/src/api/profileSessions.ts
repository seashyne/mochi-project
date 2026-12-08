// Client SDK for profile photo uploads (R2 / inline fallback) and multi-device account session tracking.
import { defaultApiClient } from './client';
import { getStoredToken, saveStoredToken } from './auth';
import type { UserProfile } from './types';

export type AccountSessionSurface = 'player' | 'studio' | 'mobile';

export interface AccountSessionItem {
  id: string;
  userId: string;
  deviceLabel: string;
  surface: AccountSessionSurface;
  ipHint: string | null;
  createdAt: string;
  lastSeenAt: string;
  online: boolean;
  isCurrent: boolean;
  username?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface ProfilePhotoResponse {
  success: boolean;
  avatarUrl: string | null;
  user: UserProfile;
}

function authHeaders(token?: string | null): Record<string, string> {
  const effective = token || defaultApiClient.getToken() || getStoredToken();
  return effective ? { Authorization: `Bearer ${effective}` } : {};
}

export function detectClientDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  const isStudio = typeof window !== 'undefined' && (window.location.port === '5174' || window.location.pathname.startsWith('/studio'));
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Macintosh|Mac OS/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Device';
  const appName = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${isStudio ? 'Mochi Studio' : appName} on ${os}`.slice(0, 64);
}

/** Shrinks/center-crops an image File into a <= 256px square PNG/WebP data URL in the browser. */
export async function resizeProfilePhotoFile(file: File, size = 256): Promise<string> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    return `data:${file.type || 'image/png'};base64,${btoa(bin)}`;
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = Math.max(0, Math.floor((bitmap.width - side) / 2));
    const sy = Math.max(0, Math.floor((bitmap.height - side) / 2));
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    const webp = canvas.toDataURL('image/webp', 0.86);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

export const profileSessionsApi = {
  async uploadAvatarPhoto(avatarDataUrl: string, token?: string | null): Promise<ProfilePhotoResponse> {
    const headers = authHeaders(token);
    const res = await defaultApiClient.post<ProfilePhotoResponse>(
      '/api/v1/auth/avatar-photo',
      { avatarUrl: avatarDataUrl },
      { headers }
    );
    const activeToken = token || defaultApiClient.getToken() || getStoredToken();
    if (activeToken && res.user) saveStoredToken(activeToken, res.user);
    return res;
  },

  async clearAvatarPhoto(token?: string | null): Promise<ProfilePhotoResponse> {
    const headers = authHeaders(token);
    const res = await defaultApiClient.delete<ProfilePhotoResponse>(
      '/api/v1/auth/avatar-photo',
      { headers }
    );
    const activeToken = token || defaultApiClient.getToken() || getStoredToken();
    if (activeToken && res.user) saveStoredToken(activeToken, res.user);
    return res;
  },

  async listSessions(token?: string | null): Promise<{
    currentSessionId: string;
    sessions: AccountSessionItem[];
  }> {
    return defaultApiClient.get('/api/v1/auth/sessions', { headers: authHeaders(token) });
  },

  async sendHeartbeat(
    surface: AccountSessionSurface,
    deviceLabel = detectClientDeviceLabel(),
    token?: string | null
  ): Promise<{ sessionId: string }> {
    return defaultApiClient.post(
      '/api/v1/auth/sessions/heartbeat',
      { surface, deviceLabel },
      { headers: authHeaders(token) }
    );
  },

  async revokeSession(sessionId: string, token?: string | null): Promise<{ success: boolean }> {
    return defaultApiClient.delete(
      `/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`,
      { headers: authHeaders(token) }
    );
  }
};
