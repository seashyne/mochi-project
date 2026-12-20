// Creator REST API for named DataStores: browse stores, keys, values and
// automatic version history, write or delete keys. Owner or admin only.

import { Hono, type Context } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { findGameByIdOrSlug } from '../services/gameDb';
import {
  deleteDataStoreEntry,
  serializeDataStoreValue,
  upsertDataStoreEntry,
  validateDataStoreName,
  validateDataStoreScope
} from '../services/dataStoreDb';
import {
  getDataStoreEntry,
  listDataStoreEntries,
  listDataStoreStores,
  listDataStoreVersions
} from '../services/dataStoreAdminDb';
import type { AppVariables, MochiEnv } from '../types/env';

export const dataStoresRouter = new Hono<{ Bindings: MochiEnv; Variables: AppVariables }>();
type StoreContext = Context<{ Bindings: MochiEnv; Variables: AppVariables }>;

async function resolveOwnedGame(c: StoreContext) {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('gameId') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  if (game.creatorId !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Forbidden' }, 403);
  }
  return game;
}

function clampLimit(raw: string | undefined, fallback: number, max: number): number {
  const value = Math.trunc(Number(raw ?? fallback));
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(max, value);
}

function invalidRequest(c: StoreContext, err: unknown) {
  return c.json({ error: err instanceof Error ? err.message : 'Invalid DataStore request' }, 400);
}

dataStoresRouter.get('/:gameId/data', authMiddleware, async (c) => {
  const game = await resolveOwnedGame(c);
  if (game instanceof Response) return game;
  const stores = await listDataStoreStores(c.env.DB, game.id);
  return c.json({ success: true, gameId: game.id, stores });
});

dataStoresRouter.get('/:gameId/data/:storeName', authMiddleware, async (c) => {
  const game = await resolveOwnedGame(c);
  if (game instanceof Response) return game;
  try {
    const storeName = validateDataStoreName(c.req.param('storeName'));
    const scope = validateDataStoreScope(c.req.query('scope'));
    const prefix = c.req.query('prefix') || '';
    const limit = clampLimit(c.req.query('limit'), 100, 500);
    const entries = await listDataStoreEntries(c.env.DB, game.id, storeName, scope, prefix, limit);
    return c.json({ success: true, gameId: game.id, storeName, scope, entries });
  } catch (err) {
    return invalidRequest(c, err);
  }
});

dataStoresRouter.get('/:gameId/data/:storeName/:key/versions', authMiddleware, async (c) => {
  const game = await resolveOwnedGame(c);
  if (game instanceof Response) return game;
  try {
    const storeName = validateDataStoreName(c.req.param('storeName'));
    const key = validateDataStoreName(c.req.param('key'), 'DataStore key');
    const scope = validateDataStoreScope(c.req.query('scope'));
    const limit = clampLimit(c.req.query('limit'), 20, 100);
    const versions = await listDataStoreVersions(c.env.DB, game.id, storeName, scope, key, limit);
    return c.json({ success: true, gameId: game.id, storeName, scope, key, versions });
  } catch (err) {
    return invalidRequest(c, err);
  }
});

dataStoresRouter.put('/:gameId/data/:storeName/:key', authMiddleware, async (c) => {
  const game = await resolveOwnedGame(c);
  if (game instanceof Response) return game;
  try {
    const storeName = validateDataStoreName(c.req.param('storeName'));
    const key = validateDataStoreName(c.req.param('key'), 'DataStore key');
    const body = (await c.req.json().catch(() => ({}))) as { value?: unknown; scope?: unknown };
    if (!('value' in body) || body.value === undefined) {
      return c.json({ error: 'value is required' }, 400);
    }
    const scope = validateDataStoreScope(body.scope);
    serializeDataStoreValue(body.value);
    await upsertDataStoreEntry(c.env.DB, game.id, storeName, scope, key, body.value);
    const entry = await getDataStoreEntry(c.env.DB, game.id, storeName, scope, key);
    return c.json({ success: true, entry }, 200);
  } catch (err) {
    return invalidRequest(c, err);
  }
});

dataStoresRouter.delete('/:gameId/data/:storeName/:key', authMiddleware, async (c) => {
  const game = await resolveOwnedGame(c);
  if (game instanceof Response) return game;
  try {
    const storeName = validateDataStoreName(c.req.param('storeName'));
    const key = validateDataStoreName(c.req.param('key'), 'DataStore key');
    const scope = validateDataStoreScope(c.req.query('scope'));
    const removed = await deleteDataStoreEntry(c.env.DB, game.id, storeName, scope, key);
    return c.json({ success: true, removed }, 200);
  } catch (err) {
    return invalidRequest(c, err);
  }
});
