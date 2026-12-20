// Authenticated & public D1 routes for user presence, community groups, announcements, and Mochi Plus.

import { Hono } from 'hono';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import {
  createGroup,
  getPlusStatus,
  listAnnouncements,
  listGroups,
  markAnnouncementsRead,
  setPlusStatus,
  toggleGroupMembership,
  upsertUserPresence,
  type PresenceStatus
} from '../services/socialCommunityDb';
import type { AppVariables, MochiEnv } from '../types/env';

export const socialCommunityRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

socialCommunityRouter.post('/presence', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    status?: PresenceStatus;
    gameId?: string | null;
    shard?: number | null;
  };
  const updated = await upsertUserPresence(c.env.DB, user.id, {
    status: body.status ?? 'online',
    gameId: body.gameId ?? null,
    shard: body.shard ?? null
  });
  return c.json({ success: true, ...updated }, 200);
});

socialCommunityRouter.get('/groups', optionalAuthMiddleware, async (c) => {
  const userId = c.get('user')?.id ?? null;
  const groups = await listGroups(c.env.DB, userId);
  return c.json({ success: true, groups }, 200);
});

socialCommunityRouter.post('/groups', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { name?: string; description?: string };
  if (!body.name || !body.name.trim()) {
    return c.json({ error: 'Group name is required' }, 400);
  }
  const group = await createGroup(c.env.DB, user.id, body.name, body.description ?? '');
  return c.json({ success: true, group }, 201);
});

socialCommunityRouter.post('/groups/:id/toggle', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const groupId = c.req.param('id') || '';
  if (!groupId) return c.json({ error: 'Group ID is required' }, 400);
  const res = await toggleGroupMembership(c.env.DB, user.id, groupId);
  if (!res) return c.json({ error: 'Group not found' }, 404);
  return c.json({ success: true, ...res }, 200);
});

socialCommunityRouter.get('/announcements', optionalAuthMiddleware, async (c) => {
  const userId = c.get('user')?.id ?? null;
  const announcements = await listAnnouncements(c.env.DB, userId);
  return c.json({ success: true, announcements }, 200);
});

socialCommunityRouter.post('/announcements/read', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  await markAnnouncementsRead(c.env.DB, user.id, ids);
  return c.json({ success: true }, 200);
});

socialCommunityRouter.get('/plus', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const membership = await getPlusStatus(c.env.DB, user.id);
  return c.json({ success: true, membership }, 200);
});

socialCommunityRouter.post('/plus', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { active?: unknown };
  const wantActive = Boolean(body.active);
  const previewAllowed =
    c.env.PAYMENT_SANDBOX_ENABLED === 'true' ||
    c.env.ENVIRONMENT !== 'production' ||
    user.role === 'admin';
  if (wantActive && !previewAllowed) {
    return c.json({ error: 'Active Mochi Plus subscription required' }, 402);
  }
  const membership = await setPlusStatus(c.env.DB, user.id, wantActive);
  return c.json({ success: true, membership }, 200);
});
