// HTTP routes for M30 cross-game TeleportService and reserved Private Servers.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import {
  createTeleportTicket,
  findPrivateServerByCode,
  listPrivateServers,
  reservePrivateServer,
  verifyTeleportTicket
} from '../services/teleportService';
import type { AppVariables, MochiEnv } from '../types/env';

export const teleportRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

teleportRouter.post('/reserve', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    gameId?: string;
    name?: string;
    maxPlayers?: number;
  };
  if (!body.gameId || !body.gameId.trim()) {
    return c.json({ error: 'gameId is required' }, 400);
  }
  const server = await reservePrivateServer(c.env.DB, body.gameId.trim(), user.id, body.name, body.maxPlayers);
  if (!server) return c.json({ error: 'Game not found' }, 404);
  return c.json({ success: true, server }, 201);
});

teleportRouter.get('/games/:id/private-servers', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const servers = await listPrivateServers(c.env.DB, c.req.param('id') || '', user.id);
  if (!servers) return c.json({ error: 'Game not found' }, 404);
  return c.json({ success: true, servers }, 200);
});

teleportRouter.get('/private-servers/:code', authMiddleware, async (c) => {
  const row = await findPrivateServerByCode(c.env.DB, c.req.param('code') || '');
  if (!row) return c.json({ error: 'Private server not found or inactive' }, 404);
  return c.json({
    success: true,
    server: {
      id: row.id,
      gameId: row.game_id,
      name: row.name,
      accessCode: row.access_code,
      maxPlayers: Number(row.max_players)
    }
  }, 200);
});

teleportRouter.post('/ticket', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    targetGameId?: string;
    shard?: number | null;
    accessCode?: string | null;
    teleportData?: unknown;
  };
  if (!body.targetGameId || !body.targetGameId.trim()) {
    return c.json({ error: 'targetGameId is required' }, 400);
  }
  const result = await createTeleportTicket(c.env.DB, c.env, user.id, {
    targetGameId: body.targetGameId.trim(),
    shard: body.shard ?? null,
    accessCode: body.accessCode ?? null,
    teleportData: body.teleportData
  });
  if (!result.ticket || !result.payload) {
    return c.json({ error: result.error || 'Teleport failed' }, result.status ?? 404);
  }
  return c.json({ success: true, ticket: result.ticket, ...result.payload }, 200);
});

teleportRouter.post('/verify', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { ticket?: string };
  if (!body.ticket) return c.json({ error: 'ticket is required' }, 400);
  const payload = await verifyTeleportTicket(c.env, body.ticket, user.id);
  if (!payload) return c.json({ error: 'Invalid or expired teleport ticket' }, 403);
  return c.json({ success: true, ...payload }, 200);
});
