// Authenticated D1 routes for friends, direct messages, and item trade offers

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import type { AppVariables, MochiEnv } from '../types/env';
import {
  addFriendship,
  listFriends,
  listMessageThreads,
  listTradeOffers,
  markMessagesRead,
  removeFriendship,
  resolveSocialTarget,
  sendDirectMessage
} from '../services/socialDb';
import { discoverPlayers, searchPlayers } from '../services/socialSearchDb';
import { acceptTradeOffer, cancelTradeOffer, createTradeOffer } from '../services/tradeDb';
import { attachFriendPresence } from '../services/socialCommunityDb';
import { sanitizeChatText } from '../services/profanityFilter';

export const socialRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

socialRouter.use('*', authMiddleware);

// Friends & Live Player Search / Discovery
socialRouter.get('/search', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const q = (c.req.query('q') || '').trim();
  const limit = Number(c.req.query('limit') || 10);
  const safeLimit = Number.isFinite(limit) ? limit : 10;
  if (!q) {
    if (c.req.query('discover') === '1') {
      const players = await discoverPlayers(c.env.DB, user.id, safeLimit);
      return c.json({ success: true, players }, 200);
    }
    return c.json({ success: true, players: [] }, 200);
  }
  const players = await searchPlayers(c.env.DB, user.id, q, safeLimit);
  return c.json({ success: true, players }, 200);
});

socialRouter.get('/friends', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const rawFriends = await listFriends(c.env.DB, user.id);
  const friends = await attachFriendPresence(c.env.DB, rawFriends);
  return c.json({ success: true, friends }, 200);
});

socialRouter.post('/friends', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { identifier?: string };
  if (!body.identifier || !body.identifier.trim()) {
    return c.json({ error: 'Player username or #ID is required' }, 400);
  }
  const target = await resolveSocialTarget(c.env.DB, body.identifier);
  if (!target || target.isBanned) return c.json({ error: 'Player not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot add yourself as a friend' }, 400);

  const friend = await addFriendship(c.env.DB, user.id, target);
  return c.json({ success: true, friend }, 201);
});

socialRouter.delete('/friends/:friendId', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  await removeFriendship(c.env.DB, user.id, c.req.param('friendId'));
  return c.json({ success: true }, 200);
});

// Direct Messages
socialRouter.get('/messages', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const threads = await listMessageThreads(c.env.DB, user.id);
  return c.json({ success: true, threads }, 200);
});

socialRouter.post('/messages', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    identifier?: string;
    recipientId?: string;
    body?: string;
  };
  const lookup = (body.recipientId || body.identifier || '').trim();
  const text = (body.body || '').trim();
  if (!lookup) return c.json({ error: 'Recipient username or #ID is required' }, 400);
  if (!text || text.length > 1000) return c.json({ error: 'Message text must be 1-1000 characters' }, 400);

  const target = await resolveSocialTarget(c.env.DB, lookup);
  if (!target || target.isBanned) return c.json({ error: 'Recipient not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot message yourself' }, 400);

  const { filtered } = sanitizeChatText(text);
  const message = await sendDirectMessage(
    c.env.DB,
    user.id,
    user.username,
    target.id,
    filtered
  );

  return c.json(
    {
      success: true,
      message,
      peer: {
        id: target.id,
        name: target.displayName || target.username,
        username: target.username,
        numericId: target.numericId
      }
    },
    201
  );
});

socialRouter.post('/messages/:peerId/read', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  await markMessagesRead(c.env.DB, user.id, c.req.param('peerId'));
  return c.json({ success: true }, 200);
});

// Trade Offers
socialRouter.get('/trades', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const offers = await listTradeOffers(c.env.DB, user.id);
  return c.json({ success: true, offers }, 200);
});

socialRouter.post('/trades', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    itemId?: string;
    recipientIdentifier?: string;
    note?: string;
  };
  if (!body.itemId || !body.recipientIdentifier) {
    return c.json({ error: 'itemId and recipientIdentifier are required' }, 400);
  }
  const target = await resolveSocialTarget(c.env.DB, body.recipientIdentifier);
  if (!target || target.isBanned) return c.json({ error: 'Recipient not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot send a trade offer to yourself' }, 400);

  try {
    const offer = await createTradeOffer(
      c.env.DB,
      user.id,
      user.username,
      target.id,
      target.displayName || target.username,
      body.itemId,
      body.note || ''
    );
    return c.json({ success: true, offer }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Trade offer failed' }, 400);
  }
});

socialRouter.post('/trades/:id/accept', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  try {
    const res = await acceptTradeOffer(c.env.DB, c.req.param('id'), user.id);
    return c.json({ success: true, status: res.status }, 200);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Could not accept trade' }, 400);
  }
});

socialRouter.post('/trades/:id/cancel', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  try {
    await cancelTradeOffer(c.env.DB, c.req.param('id'), user.id);
    return c.json({ success: true, status: 'cancelled' }, 200);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Could not cancel trade' }, 400);
  }
});
