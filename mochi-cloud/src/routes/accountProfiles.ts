// Authenticated endpoints for profile photo upload and active multi-session visibility.

import { Hono } from 'hono';
import type { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import { findUserById, updateUserAvatarUrl } from '../services/userDb';
import { fetchUserFlags, sanitizeUser } from './authHelpers';
import { sha256Hex } from '../services/sha256';
import {
  listActiveAccountSessions,
  maskIpHint,
  normalizeSurface,
  parseDeviceLabel,
  revokeAccountSession,
  upsertAccountSession
} from '../services/sessionDb';

export const accountProfilesRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_INLINE_DATA_URL = 160 * 1024;
const ALLOWED_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp'
};

function isValidAvatarDataOrUrl(value: string): boolean {
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= MAX_INLINE_DATA_URL;
  }
  if (value.startsWith('/') && value.includes('/avatars/')) return true;
  return /^https:\/\/[^\s]+$/i.test(value) && value.length <= 512;
}

// POST /api/v1/auth/avatar-photo - Upload or set user profile photo
accountProfilesRouter.post('/avatar-photo', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  if (!sessionUser) return c.json({ error: 'Unauthorized' }, 401);

  const user = await findUserById(c.env.DB, sessionUser.id);
  if (!user) return c.json({ error: 'User not found' }, 404);

  const contentType = (c.req.header('Content-Type') || '').toLowerCase();
  let nextAvatarUrl: string | null = null;

  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData().catch(() => null);
    const upload = form?.get('file') as unknown as
      | { type?: unknown; arrayBuffer?: () => Promise<ArrayBuffer> }
      | string
      | null;
    if (!upload || typeof upload === 'string' || typeof upload.arrayBuffer !== 'function') {
      return c.json({ error: 'Image file is required' }, 400);
    }
    const mimeType = typeof upload.type === 'string' ? upload.type.toLowerCase() : '';
    const ext = ALLOWED_MIME[mimeType];
    if (!ext) {
      return c.json({ error: 'Supported image types: PNG, JPG, WebP' }, 400);
    }
    const bytes = new Uint8Array(await upload.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) {
      return c.json({ error: 'Image size must be between 1 byte and 2 MB' }, 400);
    }
    const bucket = c.env.ASSETS as R2Bucket | undefined;
    if (bucket && typeof bucket.put === 'function') {
      const key = `avatars/${user.id}/${sha256Hex(bytes).slice(0, 20)}.${ext}`;
      await bucket.put(key, bytes, {
        httpMetadata: { contentType: mimeType, cacheControl: 'public, max-age=31536000, immutable' }
      });
      const publicBase = (c.env.PUBLIC_ASSETS_URL || 'https://assets-game.lenout.com').replace(/\/+$/, '');
      nextAvatarUrl = `${publicBase}/${key}`;
    } else {
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const dataUri = `data:${mimeType};base64,${btoa(binary)}`;
      if (dataUri.length > MAX_INLINE_DATA_URL) {
        return c.json({ error: 'Image too large for inline fallback storage' }, 400);
      }
      nextAvatarUrl = dataUri;
    }
  } else {
    const body = (await c.req.json().catch(() => ({}))) as { avatarUrl?: unknown };
    const raw = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : '';
    if (!raw || !isValidAvatarDataOrUrl(raw)) {
      return c.json({ error: 'Invalid profile photo URL or image format' }, 400);
    }
    const bucket = c.env.ASSETS as R2Bucket | undefined;
    const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(raw);
    if (dataMatch && bucket && typeof bucket.put === 'function') {
      const mime = dataMatch[1].toLowerCase();
      const ext = ALLOWED_MIME[mime] || 'png';
      const bin = atob(dataMatch[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const key = `avatars/${user.id}/${sha256Hex(bytes).slice(0, 20)}.${ext}`;
      await bucket.put(key, bytes, {
        httpMetadata: { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' }
      });
      const publicBase = (c.env.PUBLIC_ASSETS_URL || 'https://assets-game.lenout.com').replace(/\/+$/, '');
      nextAvatarUrl = `${publicBase}/${key}`;
    } else {
      nextAvatarUrl = raw;
    }
  }

  await updateUserAvatarUrl(c.env.DB, user.id, nextAvatarUrl);
  const updated = await findUserById(c.env.DB, user.id);
  const flags = await fetchUserFlags(c.env.DB, user.id);
  return c.json({
    success: true,
    avatarUrl: nextAvatarUrl,
    user: sanitizeUser(updated || user, flags?.is_verified === 1, flags)
  }, 200);
});

// DELETE /api/v1/auth/avatar-photo - Revert back to procedural 3D avatar
accountProfilesRouter.delete('/avatar-photo', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  if (!sessionUser) return c.json({ error: 'Unauthorized' }, 401);
  const user = await findUserById(c.env.DB, sessionUser.id);
  if (!user) return c.json({ error: 'User not found' }, 404);

  await updateUserAvatarUrl(c.env.DB, user.id, null);
  const flags = await fetchUserFlags(c.env.DB, user.id);
  return c.json({
    success: true,
    avatarUrl: null,
    user: sanitizeUser({ ...user, avatarUrl: null }, flags?.is_verified === 1, flags)
  }, 200);
});

// GET /api/v1/auth/sessions - Active sessions & devices using the same account
accountProfilesRouter.get('/sessions', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  if (!sessionUser) return c.json({ error: 'Unauthorized' }, 401);

  const currentSid = sessionUser.sid || `legacy_${sessionUser.id.slice(0, 12)}`;
  const user = await findUserById(c.env.DB, sessionUser.id);
  const rows = await listActiveAccountSessions(c.env.DB, sessionUser.id, currentSid);
  const sessions = rows.map((row) => ({
    ...row,
    username: user?.username || sessionUser.username,
    displayName: user?.displayName || sessionUser.username,
    avatarUrl: user?.avatarUrl ?? null
  }));

  return c.json({ success: true, currentSessionId: currentSid, sessions }, 200);
});

// POST /api/v1/auth/sessions/heartbeat - Register/refresh device presence on this account
accountProfilesRouter.post('/sessions/heartbeat', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  if (!sessionUser) return c.json({ error: 'Unauthorized' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    surface?: unknown;
    deviceLabel?: unknown;
  };
  const currentSid = sessionUser.sid || `legacy_${sessionUser.id.slice(0, 12)}`;
  const deviceLabel = parseDeviceLabel(
    c.req.header('User-Agent'),
    typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined
  );
  const ipHint = maskIpHint(c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'));

  await upsertAccountSession(c.env.DB, {
    id: currentSid,
    userId: sessionUser.id,
    deviceLabel,
    surface: normalizeSurface(body.surface),
    ipHint
  });

  const user = await findUserById(c.env.DB, sessionUser.id);
  const rows = await listActiveAccountSessions(c.env.DB, sessionUser.id, currentSid);
  const sessions = rows.map((row) => ({
    ...row,
    username: user?.username || sessionUser.username,
    displayName: user?.displayName || sessionUser.username,
    avatarUrl: user?.avatarUrl ?? null
  }));
  return c.json({ success: true, currentSessionId: currentSid, sessions }, 200);
});

// DELETE /api/v1/auth/sessions/:sessionId - Sign out another device/session
accountProfilesRouter.delete('/sessions/:sessionId', authMiddleware, async (c) => {
  const sessionUser = c.get('user');
  const sessionId = c.req.param('sessionId');
  if (!sessionUser || !sessionId) return c.json({ error: 'Unauthorized' }, 401);

  const removed = await revokeAccountSession(c.env.DB, sessionUser.id, sessionId);
  return c.json({ success: removed, sessionId }, removed ? 200 : 404);
});
