// Creator marketplace routes: browse active listings, publish a listing for a
// file you own, buy (free listings grant instantly; paid ones debit coins and
// grant in the same write), and record an insert as a "use".

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import type { AppVariables, MochiEnv } from '../types/env';
import { settlePurchase } from '../services/revenueSettlement';
import { resolveEscrowDays } from '../services/economyEscrow';
import { findFileById } from '../services/fileDb';
import { findCurrentVersion } from '../services/assetVersionDb';
import {
  buildListingId,
  createListing,
  findListingByFileAndSeller,
  findListingById,
  incrementListingUses,
  listActiveListings,
  recordPurchase,
  updateListingStatus,
  type ListingLicense
} from '../services/marketplaceDb';

type MarketContext = { Bindings: MochiEnv; Variables: AppVariables };

export const marketplaceRouter = new Hono<MarketContext>();

const LICENSES: Set<string> = new Set(['cc0', 'mochi-free', 'paid']);
const MAX_PRICE = 1_000_000;

// GET /api/v1/marketplace - Browse active listings (kind, q, limit)
marketplaceRouter.get('/', async (c) => {
  const items = await listActiveListings(c.env.DB, {
    kind: c.req.query('kind')?.trim() || undefined,
    q: c.req.query('q')?.trim() || undefined,
    limit: Number(c.req.query('limit')) || undefined
  });
  return c.json({ success: true, items }, 200);
});

// POST /api/v1/marketplace - Publish a listing for a file you own
marketplaceRouter.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const body = (await c.req.json().catch(() => null)) as
    | { fileId?: unknown; title?: unknown; description?: unknown; tags?: unknown; license?: unknown; priceCoins?: unknown }
    | null;
  if (!body || typeof body.fileId !== 'string') {
    return c.json({ error: 'fileId is required' }, 400);
  }
  const file = await findFileById(c.env.DB, body.fileId);
  if (!file || file.ownerId !== user.id) {
    return c.json({ error: 'File not found or not yours' }, 404);
  }
  const existing = await findListingByFileAndSeller(c.env.DB, file.id, user.id);
  if (existing) {
    return c.json({ error: 'This file is already listed', listingId: existing.id }, 409);
  }

  const license = String(body.license ?? 'mochi-free');
  if (!LICENSES.has(license)) {
    return c.json({ error: 'license must be one of cc0, mochi-free, paid' }, 400);
  }
  const priceCoins = Number(body.priceCoins ?? 0);
  if (!Number.isFinite(priceCoins) || priceCoins < 0 || priceCoins > MAX_PRICE) {
    return c.json({ error: `priceCoins must be 0..${MAX_PRICE}` }, 400);
  }
  if (license !== 'paid' && priceCoins !== 0) {
    return c.json({ error: 'Only paid listings may set a price' }, 400);
  }

  const now = new Date().toISOString();
  const current = await findCurrentVersion(c.env.DB, file.id);
  const listing = await createListing(c.env.DB, {
    id: buildListingId(),
    fileId: file.id,
    sellerId: user.id,
    title: String(body.title ?? file.name).slice(0, 120),
    description: String(body.description ?? '').slice(0, 1000),
    tags: String(body.tags ?? '').slice(0, 200),
    kind: file.kind,
    license: license as ListingLicense,
    priceCoins: Math.floor(priceCoins),
    pinnedVersionId: current?.id ?? null,
    // Free listings whose file already scanned clean go live immediately;
    // everything else (paid, or unscanned) waits for moderation.
    status: license === 'paid' || file.scanStatus !== 'clean' ? 'pending' : 'active',
    reviewNote: null,
    usesCount: 0,
    createdAt: now,
    updatedAt: now
  });
  return c.json({ success: true, listing }, 201);
});

// POST /api/v1/marketplace/:id/buy - Buy (or take) a listing
marketplaceRouter.post('/:id/buy', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const listing = await findListingById(c.env.DB, c.req.param('id') ?? '');
  if (!listing || listing.status !== 'active') {
    return c.json({ error: 'Listing not available' }, 404);
  }
  if (listing.sellerId === user.id) {
    return c.json({ error: 'You already own this asset' }, 409);
  }

  try {
    const { purchase } = await recordPurchase(c.env.DB, {
      listing,
      buyerId: user.id,
      versionId: listing.pinnedVersionId,
      settle: async (refId) => {
        const settled = await settlePurchase(c.env.DB, {
          source: 'marketplace_asset',
          buyerId: user.id,
          creatorId: listing.sellerId,
          priceCoins: listing.priceCoins,
          refId,
          buyerReason: `marketplace-purchase:${listing.title}`,
          creatorReason: `marketplace-sale:${listing.title}`,
          escrowHoldDays: resolveEscrowDays(c.env)
        });
        return {
          creatorPayout: settled.split.creatorPayout,
          platformFee: settled.split.platformFee,
          promoUsed: settled.split.promoUsed,
          cashUsed: settled.split.cashUsed
        };
      }
    });
    return c.json({ success: true, purchase }, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Purchase failed';
    const status = msg.includes('Insufficient') ? 402 : 400;
    return c.json({ error: msg }, status);
  }
});

// POST /api/v1/marketplace/:id/use - Record an insert from the marketplace
marketplaceRouter.post('/:id/use', async (c) => {
  const listing = await findListingById(c.env.DB, c.req.param('id'));
  if (!listing || listing.status !== 'active') {
    return c.json({ error: 'Listing not available' }, 404);
  }
  await incrementListingUses(c.env.DB, listing.id);
  return c.json({ success: true, listingId: listing.id }, 200);
});

// DELETE /api/v1/marketplace/:id - Delist your own listing
marketplaceRouter.delete('/:id', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const ok = await updateListingStatus(c.env.DB, c.req.param('id') ?? '', user.id, 'delisted', new Date().toISOString());
  if (!ok) return c.json({ error: 'Listing not found or not yours' }, 404);
  return c.json({ success: true }, 200);
});
