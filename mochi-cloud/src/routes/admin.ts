import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { adminMiddleware } from '../middleware/admin';
import {
  AdminUserRole,
  AdminGameStatus,
  getAdminStats,
  listAdminUsers,
  updateAdminUser,
  listAdminGames,
  moderateAdminGame,
  listAdminAuditLogs
} from '../services/adminDb';
import { listAdminReports, resolveAdminReport, type ModerationAction } from '../services/adminReportsDb';
import {
  ADMIN_ASSET_STATUSES,
  listAdminAvatarAssets,
  setAdminAvatarAssetStatus
} from '../services/avatarModerationDb';
import type { AssetStatus } from '../services/avatarAssetDb';
import { listAdminPayoutRequests, reviewPayoutRequest, type PayoutReviewAction } from '../services/paymentDb';

const VALID_ROLES: ReadonlySet<string> = new Set(['player', 'creator', 'admin']);
const VALID_GAME_STATUSES: ReadonlySet<string> = new Set(['draft', 'published', 'rejected', 'archived']);

export const adminRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// Protect all Administrative Backoffice endpoints with live RBAC verification
adminRouter.use('*', adminMiddleware);

// GET /api/v1/admin/stats - Retrieve real-time platform KPIs and telemetry counts
adminRouter.get('/stats', async (c) => {
  const stats = await getAdminStats(c.env.DB);
  return c.json({ ok: true, stats }, 200);
});

// GET /api/v1/admin/users - Paginated user directory with optional search filter
adminRouter.get('/users', async (c) => {
  const query = c.req.query('query') ?? c.req.query('search') ?? '';
  const page = parseInt(c.req.query('page') || '1', 10) || 1;
  const limit = parseInt(c.req.query('limit') || '20', 10) || 20;

  const result = await listAdminUsers(c.env.DB, { query, page, limit });
  return c.json({ ok: true, ...result }, 200);
});

// PATCH /api/v1/admin/users/:id - Update user suspension, coins, or role with audit logging
adminRouter.patch('/users/:id', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);

  const userId = c.req.param('id');
  if (!userId) return c.json({ error: 'User ID is required' }, 400);

  const body = (await c.req.json().catch(() => null)) as {
    isBanned?: unknown;
    coins?: unknown;
    role?: unknown;
  } | null;

  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Valid JSON payload is required' }, 400);
  }

  if (body.role !== undefined && (typeof body.role !== 'string' || !VALID_ROLES.has(body.role))) {
    return c.json({ error: 'Invalid role. Allowed roles: player, creator, admin' }, 400);
  }
  if (body.coins !== undefined && (typeof body.coins !== 'number' || !Number.isFinite(body.coins))) {
    return c.json({ error: 'Invalid coins value' }, 400);
  }
  if (body.isBanned !== undefined && typeof body.isBanned !== 'boolean') {
    return c.json({ error: 'Invalid isBanned flag' }, 400);
  }

  const updated = await updateAdminUser(
    c.env.DB,
    userId,
    {
      isBanned: body.isBanned as boolean | undefined,
      coins: body.coins as number | undefined,
      role: body.role as AdminUserRole | undefined
    },
    { id: admin.id, username: admin.username }
  );

  if (!updated) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({ ok: true, user: updated }, 200);
});

// GET /api/v1/admin/games - Paginated game submissions across draft/published/rejected/archived
adminRouter.get('/games', async (c) => {
  const query = c.req.query('query') ?? c.req.query('search') ?? '';
  const status = c.req.query('status') || undefined;
  const page = parseInt(c.req.query('page') || '1', 10) || 1;
  const limit = parseInt(c.req.query('limit') || '20', 10) || 20;

  const result = await listAdminGames(c.env.DB, { query, status, page, limit });
  return c.json({ ok: true, ...result }, 200);
});

// PATCH /api/v1/admin/games/:id - Approve, reject, archive, or feature a game submission
adminRouter.patch('/games/:id', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);

  const gameId = c.req.param('id');
  if (!gameId) return c.json({ error: 'Game ID is required' }, 400);

  const body = (await c.req.json().catch(() => null)) as {
    status?: unknown;
    isFeatured?: unknown;
  } | null;

  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Valid JSON payload is required' }, 400);
  }

  if (body.status !== undefined && (typeof body.status !== 'string' || !VALID_GAME_STATUSES.has(body.status))) {
    return c.json({ error: 'Invalid game status' }, 400);
  }
  if (body.isFeatured !== undefined && typeof body.isFeatured !== 'boolean') {
    return c.json({ error: 'Invalid isFeatured flag' }, 400);
  }

  const moderated = await moderateAdminGame(
    c.env.DB,
    gameId,
    {
      status: body.status as AdminGameStatus | undefined,
      isFeatured: body.isFeatured as boolean | undefined
    },
    { id: admin.id, username: admin.username }
  );

  if (!moderated) {
    return c.json({ error: 'Game not found' }, 404);
  }

  return c.json({ ok: true, game: moderated }, 200);
});

// GET /api/v1/admin/audit-logs - Paginated administrative audit logs ordered newest first
adminRouter.get('/audit-logs', async (c) => {
  const page = parseInt(c.req.query('page') || '1', 10) || 1;
  const limit = parseInt(c.req.query('limit') || '50', 10) || 50;

  const result = await listAdminAuditLogs(c.env.DB, { page, limit });
  return c.json({ ok: true, ...result }, 200);
});

// GET /api/v1/admin/reports - Paginated player/world moderation reports queue (M33)
adminRouter.get('/reports', async (c) => {
  const status = c.req.query('status') || 'open';
  const page = parseInt(c.req.query('page') || '1', 10) || 1;
  const limit = parseInt(c.req.query('limit') || '20', 10) || 20;
  const result = await listAdminReports(c.env.DB, { status, page, limit });
  return c.json({ ok: true, ...result }, 200);
});

const VALID_REPORT_ACTIONS = new Set(['resolve', 'dismiss', 'ban_user', 'suspend_game']);

// POST /api/v1/admin/reports/:id/resolve - Moderate a player or world report
adminRouter.post('/reports/:id/resolve', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const reportId = c.req.param('id') || '';
  const body = (await c.req.json().catch(() => ({}))) as { action?: string };
  const action = (body.action || 'resolve') as ModerationAction;
  if (!VALID_REPORT_ACTIONS.has(action)) {
    return c.json({ error: 'Invalid moderation action' }, 400);
  }
  const updated = await resolveAdminReport(c.env.DB, reportId, action, { id: admin.id, username: admin.username });
  if (!updated) return c.json({ error: 'Report not found' }, 404);
  return c.json({ ok: true, report: updated }, 200);
});

// POST /api/v1/admin/shop-items/:id/feature - curate the shop's featured shelf
adminRouter.post('/shop-items/:id/feature', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const itemId = c.req.param('id') || '';
  const body = (await c.req.json().catch(() => null)) as { featured?: unknown } | null;
  if (!body || typeof body.featured !== 'boolean') {
    return c.json({ error: 'featured must be a boolean' }, 400);
  }
  const existing = await c.env.DB.prepare('SELECT id FROM shop_items WHERE id = ? LIMIT 1').bind(itemId).first<{ id: string }>();
  if (!existing) return c.json({ error: 'Shop item not found' }, 404);
  await c.env.DB.prepare('UPDATE shop_items SET featured = ?, updated_at = ? WHERE id = ?')
    .bind(body.featured ? 1 : 0, new Date().toISOString(), itemId).run();
  await c.env.DB.prepare(
    `INSERT INTO audit_logs (id, admin_id, admin_username, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, 'shop_item', ?, ?, ?)`
  ).bind(
    `al_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
    admin.id, admin.username,
    body.featured ? 'shop_item.featured' : 'shop_item.unfeatured',
    itemId, JSON.stringify({ featured: body.featured }), new Date().toISOString()
  ).run();
  return c.json({ ok: true, itemId, featured: body.featured }, 200);
});

const VALID_PAYOUT_ACTIONS = new Set<PayoutReviewAction>(['approve', 'reject', 'mark_paid']);

// GET /api/v1/admin/payouts - Creator DevEx cashout review queue (M34)
adminRouter.get('/payouts', async (c) => {
  const status = c.req.query('status') || 'pending';
  const payouts = await listAdminPayoutRequests(c.env.DB, status);
  return c.json({ ok: true, payouts }, 200);
});

// POST /api/v1/admin/payouts/:id/review - Approve, reject (refund), or mark payout as paid
adminRouter.post('/payouts/:id/review', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);
  const requestId = c.req.param('id') || '';
  const body = (await c.req.json().catch(() => ({}))) as { action?: PayoutReviewAction; note?: string };
  if (!body.action || !VALID_PAYOUT_ACTIONS.has(body.action)) {
    return c.json({ error: 'Invalid payout action' }, 400);
  }
  try {
    const reviewed = await reviewPayoutRequest(c.env.DB, requestId, body.action, { id: admin.id, username: admin.username }, body.note);
    if (!reviewed) return c.json({ error: 'Payout request not found' }, 404);
    return c.json({ ok: true, payout: reviewed }, 200);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Unable to review payout' }, 409);
  }
});

// GET /api/v1/admin/avatar-assets - Every wearable asset with its moderation status
adminRouter.get('/avatar-assets', async (c) => {
  const status = c.req.query('status') || undefined;
  const slot = c.req.query('slot') || undefined;
  const query = c.req.query('query') ?? c.req.query('search') ?? '';
  const page = parseInt(c.req.query('page') || '1', 10) || 1;
  const limit = parseInt(c.req.query('limit') || '20', 10) || 20;

  const result = await listAdminAvatarAssets(c.env.DB, { status, slot, query, page, limit });
  return c.json({ ok: true, ...result }, 200);
});

// PATCH /api/v1/admin/avatar-assets/:id - Delist, block, or restore a wearable asset
adminRouter.patch('/avatar-assets/:id', async (c) => {
  const admin = c.get('user');
  if (!admin) return c.json({ error: 'Unauthorized' }, 401);

  const assetId = c.req.param('id');
  if (!assetId) return c.json({ error: 'Asset ID is required' }, 400);

  const body = (await c.req.json().catch(() => null)) as {
    status?: unknown;
    reason?: unknown;
  } | null;

  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Valid JSON payload is required' }, 400);
  }
  if (typeof body.status !== 'string' || !ADMIN_ASSET_STATUSES.has(body.status)) {
    return c.json({ error: 'Invalid asset status. Allowed: active, delisted, blocked' }, 400);
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
  if (body.status === 'blocked' && !reason) {
    return c.json({ error: 'A reason is required to block an asset' }, 400);
  }

  const updated = await setAdminAvatarAssetStatus(
    c.env.DB,
    assetId,
    body.status as AssetStatus,
    { id: admin.id, username: admin.username },
    reason
  );
  if (!updated) {
    return c.json({ error: 'Avatar asset not found' }, 404);
  }

  return c.json({ ok: true, asset: updated }, 200);
});
