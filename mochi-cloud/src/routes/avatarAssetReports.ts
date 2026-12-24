// Player reports on wearable assets. Mounted at /api/v1/avatar-assets.
// A report lands in the existing player_reports queue (target_type='asset')
// so the Admin Portal moderation queue picks it up with no new table.

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import {
  ASSET_REPORT_DAILY_CAP,
  ASSET_REPORT_MAX_DESCRIPTION,
  ASSET_REPORT_MIN_DESCRIPTION,
  ASSET_REPORT_WHY,
  countRecentAssetReports,
  createAssetReport,
  hasOpenAssetReport,
  type AssetReportWhy
} from '../services/assetReportDb';

export const assetReportsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

interface ReportBody {
  assetId?: unknown;
  why?: unknown;
  description?: unknown;
}

// POST /api/v1/avatar-assets/reports - report a wearable (hat, shirt, ...)
assetReportsRouter.post('/reports', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const body = (await c.req.json().catch(() => null)) as ReportBody | null;
  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Valid JSON body is required' }, 400);
  }

  const assetId = typeof body.assetId === 'string' ? body.assetId.trim() : '';
  if (!assetId) return c.json({ error: 'assetId is required' }, 400);

  const why = String(body.why ?? '') as AssetReportWhy;
  if (!ASSET_REPORT_WHY.includes(why)) {
    return c.json({ error: `why must be one of: ${ASSET_REPORT_WHY.join(', ')}` }, 400);
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const tooShort = description.length < ASSET_REPORT_MIN_DESCRIPTION;
  const tooLong = description.length > ASSET_REPORT_MAX_DESCRIPTION;
  if (tooShort || tooLong) {
    return c.json(
      { error: `Description must be between ${ASSET_REPORT_MIN_DESCRIPTION} and ${ASSET_REPORT_MAX_DESCRIPTION} characters` },
      400
    );
  }

  // Reportable: the asset is active or delisted (never blocked) and the
  // reporter does not own it.
  const asset = await c.env.DB
    .prepare('SELECT asset_id, status FROM avatar_assets WHERE asset_id = ? OR access_id = ? LIMIT 1')
    .bind(assetId, assetId)
    .first<{ asset_id: string; status: string }>();
  if (!asset) return c.json({ error: 'Asset not found' }, 404);
  if (asset.status === 'blocked') return c.json({ error: 'Asset is not reportable' }, 400);

  const owner = await c.env.DB
    .prepare('SELECT creator_id FROM shop_items WHERE id = ? LIMIT 1')
    .bind(asset.asset_id)
    .first<{ creator_id: string | null }>();
  if (owner?.creator_id && owner.creator_id === user.id) {
    return c.json({ error: 'You cannot report your own asset' }, 400);
  }

  const now = new Date().toISOString();
  if (await hasOpenAssetReport(c.env.DB, user.id, asset.asset_id)) {
    return c.json({ error: 'You already have an open report for this asset' }, 409);
  }
  if ((await countRecentAssetReports(c.env.DB, user.id, now)) >= ASSET_REPORT_DAILY_CAP) {
    return c.json({ error: 'Too many reports today' }, 429);
  }

  const created = await createAssetReport(
    c.env.DB,
    { assetId: asset.asset_id, why, description, reporter: { id: user.id, username: user.username } },
    now
  );
  return c.json({ success: true, report: { id: created.id, status: 'open', createdAt: created.createdAt } }, 201);
});
