// Authenticated Community Group Hub & Group Game Studio Creation routes.

import { Hono } from 'hono';
import type { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { saveStudioDraft } from '../services/draftDb';
import { setTeamSession } from '../services/studioCollabDb';
import {
  getGroupDetail,
  getGroupMemberRole,
  removeGroupMember,
  updateGroupMemberRole
} from '../services/groupStudioDb';

export const groupStudioRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

const STARTER_GROUP_OBJECTS = [
  {
    id: 'grp_spawn',
    type: 'spawn_pad',
    name: 'CommunitySpawn',
    position: { x: 0, y: 0.5, z: 0 },
    size: { x: 4, y: 0.5, z: 4 },
    color: '#00a2ff'
  },
  {
    id: 'grp_floor',
    type: 'part',
    name: 'Baseplate',
    position: { x: 0, y: -0.5, z: 0 },
    size: { x: 48, y: 1, z: 48 },
    color: '#252834'
  }
];

// GET /api/v1/social/groups/:id - Full group detail, member roster with avatars, drafts & games
groupStudioRouter.get('/groups/:id', optionalAuthMiddleware, async (c) => {
  const groupId = c.req.param('id');
  if (!groupId) return c.json({ error: 'Group ID is required' }, 400);
  const viewerId = c.get('user')?.id ?? null;
  const detail = await getGroupDetail(c.env.DB, groupId, viewerId);
  if (!detail) return c.json({ error: 'Group not found' }, 404);
  return c.json({ success: true, group: detail }, 200);
});

// PATCH /api/v1/social/groups/:id/members/:userId - Promote or demote developer role
groupStudioRouter.patch('/groups/:id/members/:userId', authMiddleware, async (c) => {
  const user = c.get('user');
  const groupId = c.req.param('id');
  const targetId = c.req.param('userId');
  if (!user || !groupId || !targetId) return c.json({ error: 'Unauthorized' }, 401);

  const callerRole = await getGroupMemberRole(c.env.DB, groupId, user.id);
  if (callerRole !== 'owner') {
    return c.json({ error: 'Only the group owner can manage member roles' }, 403);
  }
  if (targetId === user.id) {
    return c.json({ error: 'Cannot change owner role' }, 400);
  }

  const body = (await c.req.json().catch(() => ({}))) as { role?: unknown };
  const nextRole = body.role === 'developer' ? 'developer' : body.role === 'member' ? 'member' : null;
  if (!nextRole) return c.json({ error: 'Role must be developer or member' }, 400);

  const updated = await updateGroupMemberRole(c.env.DB, groupId, targetId, nextRole);
  if (!updated) return c.json({ error: 'Member not found' }, 404);
  return c.json({ success: true, userId: targetId, role: nextRole }, 200);
});

// DELETE /api/v1/social/groups/:id/members/:userId - Remove a member (owner only)
groupStudioRouter.delete('/groups/:id/members/:userId', authMiddleware, async (c) => {
  const user = c.get('user');
  const groupId = c.req.param('id');
  const targetId = c.req.param('userId');
  if (!user || !groupId || !targetId) return c.json({ error: 'Unauthorized' }, 401);

  const callerRole = await getGroupMemberRole(c.env.DB, groupId, user.id);
  if (callerRole !== 'owner') {
    return c.json({ error: 'Only the group owner can remove members' }, 403);
  }
  if (targetId === user.id) return c.json({ error: 'Owner cannot remove self' }, 400);

  const removed = await removeGroupMember(c.env.DB, groupId, targetId);
  if (!removed) return c.json({ error: 'Member not found' }, 404);
  return c.json({ success: true, removedId: targetId }, 200);
});

// POST /api/v1/social/groups/:id/projects - Create a shared community game draft for Mochi Studio
groupStudioRouter.post('/groups/:id/projects', authMiddleware, async (c) => {
  const user = c.get('user');
  const groupId = c.req.param('id');
  if (!user || !groupId) return c.json({ error: 'Unauthorized' }, 401);

  const role = await getGroupMemberRole(c.env.DB, groupId, user.id);
  if (role !== 'owner' && role !== 'developer') {
    return c.json({ error: 'Join as a group developer or owner to start a community project' }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as { title?: unknown; description?: unknown };
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : 'Community World';
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 240) : null;
  const draftId = crypto.randomUUID();
  const now = new Date().toISOString();
  const manifestJson = JSON.stringify({
    objects: STARTER_GROUP_OBJECTS,
    scriptCode: `print("Community world ${title.replace(/"/g, '')} ready!")`,
    language: 'lua',
    version: '1.0.0',
    gameVersion: '1.0.0',
    groupId
  });

  const saved = await saveStudioDraft(c.env.DB, {
    id: draftId,
    creatorId: user.id,
    groupId,
    gameId: null,
    title,
    description,
    slug: null,
    manifestJson,
    manifestKey: null,
    manifestHash: null,
    manifestSize: null,
    versionNumber: '1.0.0',
    saveVersion: 1,
    gameVersion: '1.0.0',
    isAutosave: false,
    createdAt: now,
    updatedAt: now
  });

  await setTeamSession(c.env.DB, draftId, user.id, true);
  return c.json({ success: true, draft: saved }, 201);
});
