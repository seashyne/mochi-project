// Routes for game engagement (likes, dislikes, favorites) and live server shard listings.

import { Hono } from 'hono';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { findGameByIdOrSlug } from '../services/gameDb';
import {
  getGameEngagement,
  listGameServerShards,
  setGameVote,
  toggleGameFavorite
} from '../services/gameEngagementDb';
import type { AppVariables, MochiEnv } from '../types/env';

export const gameEngagementRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

gameEngagementRouter.get('/:id/engagement', optionalAuthMiddleware, async (c) => {
  const idOrSlug = c.req.param('id') || '';
  if (!idOrSlug) return c.json({ error: 'Game ID is required' }, 400);
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);

  const userId = c.get('user')?.id ?? null;
  const engagement = await getGameEngagement(c.env.DB, game.id, userId);
  return c.json({ success: true, ...engagement }, 200);
});

gameEngagementRouter.post('/:id/vote', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const idOrSlug = c.req.param('id') || '';
  if (!idOrSlug) return c.json({ error: 'Game ID is required' }, 400);
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { vote?: unknown };
  const rawVote = Number(body.vote);
  if (rawVote !== 1 && rawVote !== -1 && rawVote !== 0) {
    return c.json({ error: 'vote must be 1, -1, or 0' }, 400);
  }

  const engagement = await setGameVote(c.env.DB, user.id, game.id, rawVote);
  return c.json({ success: true, ...engagement }, 200);
});

gameEngagementRouter.post('/:id/favorite', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const idOrSlug = c.req.param('id') || '';
  if (!idOrSlug) return c.json({ error: 'Game ID is required' }, 400);
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { favorite?: unknown };
  const desired = typeof body.favorite === 'boolean' ? body.favorite : undefined;
  const engagement = await toggleGameFavorite(c.env.DB, user.id, game.id, desired);
  return c.json({ success: true, ...engagement }, 200);
});

gameEngagementRouter.get('/:id/servers', async (c) => {
  const idOrSlug = c.req.param('id');
  if (!idOrSlug) return c.json({ error: 'Game ID is required' }, 400);
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);

  const baseKey = game.slug.toLowerCase();
  const servers = await listGameServerShards(c.env, baseKey, game.maxPlayers);
  return c.json({ success: true, gameId: game.id, slug: game.slug, servers }, 200);
});
