// Mochi Plus subscription checkout routes (/api/v1/payments/plus/*).
// Live gateway webhook completes payment in production; sandbox settle is dev/staging only.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import type { PaymentCurrency, PaymentProvider } from '../services/paymentProviders';
import {
  activatePlusFromOrder,
  createPlusCheckoutOrder,
  MOCHI_PLUS_MONTHLY_COINS,
  MOCHI_PLUS_PRICE_THB_SATANG,
  MOCHI_PLUS_PRICE_USD_CENTS
} from '../services/plusSubscriptionDb';
import { getPlusStatus, setPlusStatus } from '../services/socialContentDb';
import type { AppVariables, MochiEnv } from '../types/env';

const VALID_PROVIDERS = new Set<PaymentProvider>(['stripe', 'promptpay', 'sandbox']);

function isSandboxAllowed(env: MochiEnv): boolean {
  return env.PAYMENT_SANDBOX_ENABLED === 'true' || env.ENVIRONMENT !== 'production';
}

export const plusPaymentsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// GET /api/v1/payments/plus/plan - Plan pricing, perks flags, and active providers
plusPaymentsRouter.get('/plan', (c) => {
  return c.json({
    success: true,
    plan: {
      id: 'mochi_plus_monthly',
      monthlyCoinsGrant: MOCHI_PLUS_MONTHLY_COINS,
      priceThbSatang: MOCHI_PLUS_PRICE_THB_SATANG,
      priceUsdCents: MOCHI_PLUS_PRICE_USD_CENTS,
      allThemesFree: true
    },
    providers: {
      stripe: Boolean(c.env.STRIPE_WEBHOOK_SECRET || c.env.PAYMENT_WEBHOOK_SECRET),
      promptpay: Boolean(c.env.PAYMENT_WEBHOOK_SECRET),
      sandbox: isSandboxAllowed(c.env)
    }
  }, 200);
});

// GET /api/v1/payments/plus/status - Authenticated user's membership status
plusPaymentsRouter.get('/status', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const membership = await getPlusStatus(c.env.DB, user.id);
  return c.json({ success: true, membership }, 200);
});

// POST /api/v1/payments/plus/checkout - Create pending Mochi Plus subscription order
plusPaymentsRouter.post('/checkout', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    provider?: PaymentProvider;
    currency?: PaymentCurrency;
  };
  const provider = (body.provider || 'promptpay') as PaymentProvider;
  if (!VALID_PROVIDERS.has(provider)) {
    return c.json({ error: 'Unsupported payment provider' }, 400);
  }
  if (provider === 'sandbox' && !isSandboxAllowed(c.env)) {
    return c.json({ error: 'Sandbox checkout disabled in production' }, 403);
  }
  const order = await createPlusCheckoutOrder(c.env.DB, user.id, {
    provider,
    currency: body.currency
  });
  return c.json({ success: true, order }, 201);
});

// POST /api/v1/payments/plus/sandbox/:orderId/complete - Dev/staging test activation only
plusPaymentsRouter.post('/sandbox/:orderId/complete', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  if (!isSandboxAllowed(c.env)) {
    return c.json({ error: 'Sandbox settlement disabled in production' }, 403);
  }
  try {
    const result = await activatePlusFromOrder(c.env.DB, c.req.param('orderId') || '', user.id, { requireSandbox: true });
    if (!result) return c.json({ error: 'Subscription order not found' }, 404);
    return c.json({ success: true, ...result }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Forbidden' }, 403);
  }
});

// POST /api/v1/payments/plus/cancel - Cancel active Mochi Plus membership
plusPaymentsRouter.post('/cancel', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const membership = await setPlusStatus(c.env.DB, user.id, false);
  await c.env.DB
    .prepare(`UPDATE mochi_plus_subscriptions SET status = 'cancelled', updated_at = ? WHERE user_id = ? AND status = 'active'`)
    .bind(new Date().toISOString(), user.id)
    .run();
  return c.json({ success: true, membership }, 200);
});
