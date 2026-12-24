// D1 data layer for the creator marketplace: listings expose a file with a
// license and price; a purchase writes the ledger row and the standing read
// grant together so a purchase that fails to grant access cannot complete.

import { createGrant } from './assetAccessDb';
import type { AccessGrant } from './assetAccess';

export type ListingLicense = 'cc0' | 'mochi-free' | 'paid';
export type ListingStatus = 'pending' | 'active' | 'rejected' | 'delisted';

export interface MarketplaceListing {
  id: string;
  fileId: string;
  sellerId: string;
  title: string;
  description: string;
  tags: string;
  kind: string;
  license: ListingLicense;
  priceCoins: number;
  pinnedVersionId: string | null;
  status: ListingStatus;
  reviewNote: string | null;
  usesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplacePurchase {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  priceCoins: number;
  creatorPayout?: number;
  platformFee?: number;
  promoUsed?: number;
  cashUsed?: number;
  versionId: string | null;
  createdAt: string;
}

interface ListingRow {
  id: string;
  file_id: string;
  seller_id: string;
  title: string;
  description: string | null;
  tags: string | null;
  kind: string;
  license: string;
  price_coins: number;
  pinned_version_id: string | null;
  status: string;
  review_note: string | null;
  uses_count: number;
  created_at: string;
  updated_at: string;
}

interface PurchaseRow {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  price_coins: number;
  creator_payout?: number | null;
  platform_fee?: number | null;
  promo_used?: number | null;
  cash_used?: number | null;
  version_id: string | null;
  created_at: string;
}

function mapListing(row: ListingRow): MarketplaceListing {
  return {
    id: row.id,
    fileId: row.file_id,
    sellerId: row.seller_id,
    title: row.title,
    description: row.description ?? '',
    tags: row.tags ?? '',
    kind: row.kind,
    license: row.license as ListingLicense,
    priceCoins: row.price_coins,
    pinnedVersionId: row.pinned_version_id,
    status: row.status as ListingStatus,
    reviewNote: row.review_note,
    usesCount: row.uses_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapPurchase(row: PurchaseRow): MarketplacePurchase {
  return {
    id: row.id,
    listingId: row.listing_id,
    buyerId: row.buyer_id,
    sellerId: row.seller_id,
    priceCoins: row.price_coins,
    creatorPayout: row.creator_payout ?? undefined,
    platformFee: row.platform_fee ?? undefined,
    promoUsed: row.promo_used ?? undefined,
    cashUsed: row.cash_used ?? undefined,
    versionId: row.version_id,
    createdAt: row.created_at
  };
}

export function buildListingId(): string {
  return `mk_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

export async function createListing(
  db: D1Database,
  listing: MarketplaceListing
): Promise<MarketplaceListing> {
  await db
    .prepare(
      `INSERT INTO marketplace_listings
       (id, file_id, seller_id, title, description, tags, kind, license, price_coins, pinned_version_id, status, review_note, uses_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(
      listing.id, listing.fileId, listing.sellerId, listing.title, listing.description,
      listing.tags, listing.kind, listing.license, listing.priceCoins, listing.pinnedVersionId,
      listing.status, listing.reviewNote, listing.createdAt, listing.updatedAt
    )
    .run();
  return listing;
}

export async function findListingById(db: D1Database, id: string): Promise<MarketplaceListing | null> {
  const row = await db
    .prepare('SELECT * FROM marketplace_listings WHERE id = ? LIMIT 1')
    .bind(id)
    .first<ListingRow>();
  return row ? mapListing(row) : null;
}

export async function findListingByFileAndSeller(
  db: D1Database,
  fileId: string,
  sellerId: string
): Promise<MarketplaceListing | null> {
  const row = await db
    .prepare('SELECT * FROM marketplace_listings WHERE file_id = ? AND seller_id = ? LIMIT 1')
    .bind(fileId, sellerId)
    .first<ListingRow>();
  return row ? mapListing(row) : null;
}

export async function listActiveListings(
  db: D1Database,
  filter: { kind?: string; q?: string; limit?: number } = {}
): Promise<MarketplaceListing[]> {
  const clauses = ["status = 'active'"];
  const binds: unknown[] = [];
  if (filter.kind) {
    clauses.push('kind = ?');
    binds.push(filter.kind);
  }
  if (filter.q) {
    clauses.push('(title LIKE ? OR description LIKE ? OR tags LIKE ?)');
    const needle = `%${filter.q}%`;
    binds.push(needle, needle, needle);
  }
  const limit = Math.max(1, Math.min(60, filter.limit ?? 40));
  const rows = await db
    .prepare(
      `SELECT * FROM marketplace_listings WHERE ${clauses.join(' AND ')} ORDER BY uses_count DESC, created_at DESC LIMIT ?`
    )
    .bind(...binds, limit)
    .all<ListingRow>();
  return (rows.results ?? []).map(mapListing);
}

export async function updateListingStatus(
  db: D1Database,
  id: string,
  sellerId: string,
  status: ListingStatus,
  now: string
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE marketplace_listings SET status = ?, updated_at = ? WHERE id = ? AND seller_id = ?')
    .bind(status, now, id, sellerId)
    .run();
  return Boolean(res.meta?.changes);
}

export async function findPurchase(
  db: D1Database,
  listingId: string,
  buyerId: string
): Promise<MarketplacePurchase | null> {
  const row = await db
    .prepare('SELECT * FROM marketplace_purchases WHERE listing_id = ? AND buyer_id = ? LIMIT 1')
    .bind(listingId, buyerId)
    .first<PurchaseRow>();
  return row ? mapPurchase(row) : null;
}

export interface RecordPurchaseInput {
  listing: MarketplaceListing;
  buyerId: string;
  versionId: string | null;
  settle?: (refId: string) => Promise<{
    creatorPayout: number;
    platformFee: number;
    promoUsed: number;
    cashUsed: number;
  }>;
  debit?: (amount: number, reason: string, refId: string) => Promise<void>;
}

/**
 * Writes the purchase row and the buyer's standing read grant together.
 * `settle` (or legacy `debit`) runs first so a payment that fails leaves no grant behind.
 */
export async function recordPurchase(
  db: D1Database,
  input: RecordPurchaseInput
): Promise<{ purchase: MarketplacePurchase; grant: AccessGrant }> {
  const { listing, buyerId } = input;
  const now = new Date().toISOString();
  const purchaseId = `buy_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  let creatorPayout = 0;
  let platformFee = 0;
  let promoUsed = 0;
  let cashUsed = listing.priceCoins;
  if (listing.priceCoins > 0) {
    if (input.settle) {
      const split = await input.settle(purchaseId);
      creatorPayout = split.creatorPayout;
      platformFee = split.platformFee;
      promoUsed = split.promoUsed;
      cashUsed = split.cashUsed;
    } else if (input.debit) {
      await input.debit(listing.priceCoins, 'marketplace-purchase', purchaseId);
    }
  }
  await db
    .prepare(
      `INSERT INTO marketplace_purchases
         (id, listing_id, buyer_id, seller_id, price_coins, creator_payout, platform_fee, promo_used, cash_used, version_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      purchaseId, listing.id, buyerId, listing.sellerId, listing.priceCoins,
      creatorPayout, platformFee, promoUsed, cashUsed, input.versionId, now
    )
    .run();
  const grant: AccessGrant = {
    id: `grt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
    fileId: listing.fileId,
    ownerId: listing.sellerId,
    granteeType: 'user',
    granteeId: buyerId,
    permission: 'read',
    tokenHash: null,
    label: `marketplace:${listing.id}`,
    expiresAt: null,
    createdAt: now
  };
  await createGrant(db, grant);
  return {
    purchase: {
      id: purchaseId, listingId: listing.id, buyerId, sellerId: listing.sellerId,
      priceCoins: listing.priceCoins, creatorPayout, platformFee, promoUsed,
      cashUsed, versionId: input.versionId, createdAt: now
    },
    grant
  };
}

export async function incrementListingUses(db: D1Database, listingId: string): Promise<void> {
  await db
    .prepare('UPDATE marketplace_listings SET uses_count = uses_count + 1 WHERE id = ?')
    .bind(listingId)
    .run();
}
