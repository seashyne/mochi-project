-- Migration 0034: M-D creator marketplace. Listings expose an asset (by file
-- id) with license and price; purchases are the wallet-ledger rows that also
-- serve as the standing read grant. Coins first (paid payout is a non-goal).

CREATE TABLE IF NOT EXISTS marketplace_listings (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES asset_files(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  tags TEXT DEFAULT '',
  kind TEXT NOT NULL,
  license TEXT NOT NULL DEFAULT 'mochi-free' CHECK (license IN ('cc0', 'mochi-free', 'paid')),
  price_coins INTEGER NOT NULL DEFAULT 0,
  pinned_version_id TEXT REFERENCES asset_versions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected', 'delisted')),
  review_note TEXT,
  uses_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(file_id, seller_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_kind_status ON marketplace_listings(kind, status, uses_count DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_seller ON marketplace_listings(seller_id);

CREATE TABLE IF NOT EXISTS marketplace_purchases (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  price_coins INTEGER NOT NULL DEFAULT 0,
  version_id TEXT REFERENCES asset_versions(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE(listing_id, buyer_id)
);

CREATE INDEX IF NOT EXISTS idx_marketplace_purchases_buyer ON marketplace_purchases(buyer_id);
