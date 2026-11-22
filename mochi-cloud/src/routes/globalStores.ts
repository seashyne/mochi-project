// Routes for M30 global OrderedDataStore leaderboards and cross-shard MessagingService.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { findGameByIdOrSlug } from '../services/gameDb';
import {
  getOrderedStoreSorted,
  incrementOrderedStoreScore,
  pollCrossShardMessages,
  publishCrossShardMessage,
  setOrderedStoreScore
} from '../services/globalStoreDb';
import type { AppVariables, MochiEnv } from '../types/env';

export const globalStoresRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

globalStoresRouter.get('/:gameId/ordered/:storeName', async (c) => {
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('gameId') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const storeName = c.req.param('storeName') || '';
  const ascending = c.req.query('asc') === '1' || c.req.query('asc') === 'true';
  const limitRaw = c.req.query('limit');
  const minRaw = c.req.query('min');
  const maxRaw = c.req.query('max');
  try {
    const entries = await getOrderedStoreSorted(c.env.DB, game.id, storeName, {
      ascending,
      pageSize: limitRaw ? Number(limitRaw) : undefined,
      minValue: minRaw ? Number(minRaw) : undefined,
      maxValue: maxRaw ? Number(maxRaw) : undefined
    });
    return c.json({ success: true, gameId: game.id, storeName, entries }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Invalid query' }, 400);
  }
});

globalStoresRouter.post('/:gameId/ordered/:storeName', authMiddleware, async (c) => {
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('gameId') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const storeName = c.req.param('storeName') || '';
  const body = (await c.req.json().catch(() => ({}))) as {
    key?: unknown;
    value?: unknown;
    increment?: unknown;
  };
  if (typeof body.key !== 'string' || !body.key.trim()) {
    return c.json({ error: 'key is required' }, 400);
  }
  try {
    const entry =
      typeof body.increment === 'number'
        ? await incrementOrderedStoreScore(c.env.DB, game.id, storeName, body.key, body.increment)
        : await setOrderedStoreScore(c.env.DB, game.id, storeName, body.key, Number(body.value ?? 0));
    return c.json({ success: true, entry }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Invalid store write' }, 400);
  }
});

globalStoresRouter.post('/:gameId/messaging/:topic', authMiddleware, async (c) => {
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('gameId') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const topic = c.req.param('topic') || '';
  const body = (await c.req.json().catch(() => ({}))) as {
    payload?: unknown;
    senderShard?: string;
  };
  try {
    const message = await publishCrossShardMessage(c.env.DB, game.id, topic, body.payload, body.senderShard || '');
    return c.json({ success: true, message }, 201);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Invalid topic' }, 400);
  }
});

globalStoresRouter.get('/:gameId/messaging/:topic', async (c) => {
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('gameId') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const topic = c.req.param('topic') || '';
  const since = c.req.query('since');
  try {
    const messages = await pollCrossShardMessages(c.env.DB, game.id, topic, since);
    return c.json({ success: true, messages }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Invalid topic' }, 400);
  }
});
