// HTTP routes for M34 Mochi Coins Top-Up Checkout, Signed Webhooks, and Creator DevEx Payouts.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import {
  COIN_PACKS,
  MIN_PAYOUT_COINS,
  verifyPaymentWebhookSignature,
  type PaymentCurrency,
  type PaymentProvider
} from '../services/paymentProviders';
import {
  createPayoutRequest,
  createTopupCheckout,
  fulfillTopupOrder,
  listMyPayoutRequests,
  listMyTopupOrders,
  type PayoutMethod
} from '../services/paymentDb';
import type { AppVariables, MochiEnv } from '../types/env';

const VALID_PROVIDERS = new Set<PaymentProvider>(['stripe', 'promptpay', 'sandbox']);
const VALID_METHODS = new Set<PayoutMethod>(['promptpay', 'bank', 'paypal']);

export const paymentsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

function isSandboxAllowed(env: MochiEnv): boolean {
  return env.PAYMENT_SANDBOX_ENABLED === 'true' || env.ENVIRONMENT !== 'production';
}

paymentsRouter.get('/packs', (c) => {
  return c.json({
    success: true,
    packs: COIN_PACKS,
    minPayoutCoins: MIN_PAYOUT_COINS,
    providers: {
      stripe: Boolean(c.env.STRIPE_WEBHOOK_SECRET || c.env.PAYMENT_WEBHOOK_SECRET),
      promptpay: Boolean(c.env.PAYMENT_WEBHOOK_SECRET),
      sandbox: isSandboxAllowed(c.env)
    }
  }, 200);
});

paymentsRouter.get('/orders', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const orders = await listMyTopupOrders(c.env.DB, user.id);
  return c.json({ success: true, orders }, 200);
});

paymentsRouter.post('/checkout', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    packId?: string;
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
  try {
    const order = await createTopupCheckout(c.env.DB, user.id, {
      packId: String(body.packId || ''),
      provider,
      currency: body.currency
    });
    return c.json({ success: true, order }, 201);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Checkout failed' }, 400);
  }
});

paymentsRouter.post('/sandbox/:orderId/complete', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  if (!isSandboxAllowed(c.env)) {
    return c.json({ error: 'Sandbox settlement disabled in production' }, 403);
  }
  const orderId = c.req.param('orderId') || '';
  const orders = await listMyTopupOrders(c.env.DB, user.id, 50);
  const owned = orders.find((o) => o.id === orderId);
  if (!owned) return c.json({ error: 'Order not found' }, 404);
  if (owned.provider !== 'sandbox') {
    return c.json({ error: 'Only sandbox orders can settle without webhook' }, 403);
  }
  const res = await fulfillTopupOrder(c.env.DB, { orderId });
  if (!res) return c.json({ error: 'Order not found' }, 404);
  return c.json({ success: true, ...res }, 200);
});

paymentsRouter.post('/webhook/:provider', async (c) => {
  const provider = c.req.param('provider') as PaymentProvider;
  if (!VALID_PROVIDERS.has(provider)) {
    return c.json({ error: 'Unsupported payment provider' }, 400);
  }
  const rawBody = await c.req.text();
  const sig = c.req.header('stripe-signature') || c.req.header('x-mochi-signature');
  const secret = provider === 'stripe'
    ? (c.env.STRIPE_WEBHOOK_SECRET || c.env.PAYMENT_WEBHOOK_SECRET)
    : c.env.PAYMENT_WEBHOOK_SECRET;

  const valid = await verifyPaymentWebhookSignature(secret, rawBody, sig);
  if (!valid) {
    return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  let parsed: { orderId?: string; providerRef?: string } = {};
  try {
    parsed = JSON.parse(rawBody) as { orderId?: string; providerRef?: string };
  } catch {
    return c.json({ error: 'Invalid webhook JSON' }, 400);
  }

  const fulfilled = await fulfillTopupOrder(c.env.DB, {
    orderId: parsed.orderId,
    provider,
    providerRef: parsed.providerRef
  });
  if (!fulfilled) return c.json({ error: 'Order not found' }, 404);
  return c.json({ success: true, ...fulfilled }, 200);
});

paymentsRouter.get('/payouts', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const payouts = await listMyPayoutRequests(c.env.DB, user.id);
  return c.json({ success: true, payouts }, 200);
});

paymentsRouter.post('/payouts', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    coinsRequested?: number;
    method?: PayoutMethod;
    destination?: string;
  };
  const method = (body.method || 'promptpay') as PayoutMethod;
  if (!VALID_METHODS.has(method)) {
    return c.json({ error: 'Unsupported payout method' }, 400);
  }
  try {
    const result = await createPayoutRequest(c.env.DB, user.id, {
      coinsRequested: Number(body.coinsRequested || 0),
      method,
      destination: String(body.destination || '')
    });
    return c.json({ success: true, ...result }, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Payout request failed';
    const status = msg.includes('Insufficient') ? 402 : 400;
    return c.json({ error: msg }, status);
  }
});
