// HTTP routes for M30 GamePasses, Developer Products, BillingService receipts,
// and creator revenue analytics.

import { Hono } from 'hono';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { findGameByIdOrSlug } from '../services/gameDb';
import {
  createGameProduct,
  getCreatorRevenueSummary,
  getOwnedPassIdsForGame,
  listGameProducts,
  purchaseGameProduct
} from '../services/billingDb';
import { getCreatorAnalyticsDashboard } from '../services/creatorAnalyticsDb';
import { listCreatorGameProducts, updateGameProduct } from '../services/creatorProductsDb';
import { resolveEscrowDays } from '../services/economyEscrow';
import type { AppVariables, MochiEnv } from '../types/env';

export const billingRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

billingRouter.get('/games/:id/products', optionalAuthMiddleware, async (c) => {
  const idOrSlug = c.req.param('id') || '';
  if (!idOrSlug) return c.json({ error: 'Game ID is required' }, 400);
  const viewerId = c.get('user')?.id ?? null;
  const products = await listGameProducts(c.env.DB, idOrSlug, viewerId);
  if (!products) return c.json({ error: 'Game not found' }, 404);
  return c.json({ success: true, products }, 200);
});

billingRouter.post('/games/:id/products', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const idOrSlug = c.req.param('id') || '';
  const body = (await c.req.json().catch(() => ({}))) as {
    productType?: string;
    name?: string;
    description?: string;
    priceCoins?: number;
    icon?: string;
  };
  const result = await createGameProduct(c.env.DB, idOrSlug, user.id, user.role, body);
  if (!result.product) {
    return c.json({ error: result.error || 'Unable to create product' }, result.status ?? 400);
  }
  return c.json({ success: true, product: result.product }, 201);
});

billingRouter.post('/products/:productId/buy', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const productId = c.req.param('productId') || '';
  if (!productId) return c.json({ error: 'Product ID is required' }, 400);
  try {
    const result = await purchaseGameProduct(c.env.DB, user.id, productId, {
      escrowHoldDays: resolveEscrowDays(c.env)
    });
    return c.json({ success: true, ...result }, 200);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Purchase failed';
    const status = message.includes('Insufficient') ? 402 : message.includes('already owned') ? 409 : message.includes('not found') ? 404 : 400;
    return c.json({ error: message }, status);
  }
});

billingRouter.get('/games/:id/entitlements', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('id') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const ownedPassIds = await getOwnedPassIdsForGame(c.env.DB, user.id, game.id);
  return c.json({ success: true, gameId: game.id, ownedPassIds }, 200);
});

billingRouter.get('/games/:id/passes/:productId/owns', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const game = await findGameByIdOrSlug(c.env.DB, c.req.param('id') || '');
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const productId = c.req.param('productId') || '';
  const ownedPassIds = await getOwnedPassIdsForGame(c.env.DB, user.id, game.id);
  return c.json({ success: true, owns: ownedPassIds.includes(productId) }, 200);
});

billingRouter.get('/games/:id/products/manage', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const idOrSlug = c.req.param('id') || '';
  const result = await listCreatorGameProducts(c.env.DB, idOrSlug, user.id, user.role);
  if (!result.products) {
    return c.json({ error: result.error || 'Unable to load products' }, result.status ?? 404);
  }
  return c.json({ success: true, gameId: result.gameId, products: result.products }, 200);
});

billingRouter.patch('/products/:productId', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const productId = c.req.param('productId') || '';
  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    description?: string;
    priceCoins?: number;
    icon?: string;
    active?: boolean;
  };
  const result = await updateGameProduct(c.env.DB, productId, user.id, user.role, body);
  if (!result.product) {
    return c.json({ error: result.error || 'Unable to update product' }, result.status ?? 400);
  }
  return c.json({ success: true, product: result.product }, 200);
});

billingRouter.get('/creator/revenue', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const summary = await getCreatorRevenueSummary(c.env.DB, user.id);
  return c.json({ success: true, summary }, 200);
});

billingRouter.get('/creator/analytics', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const daysParam = Number(c.req.query('days') ?? 14);
  const analytics = await getCreatorAnalyticsDashboard(
    c.env.DB,
    user.id,
    Number.isFinite(daysParam) ? daysParam : 14
  );
  return c.json({ success: true, analytics }, 200);
});
