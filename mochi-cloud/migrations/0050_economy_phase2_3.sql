-- Migration 0050: Phase 2 & 3 Economy Infrastructure
-- 1. 14-day Creator Escrow (earned_pending -> earned_balance).
-- 2. Group / Co-Creator revenue splits (sum(share_bps) = 10000).
-- 3. DevProduct ProcessReceipt delivery status.
-- 4. Webhook replay protection, top-up refund/dispute states, and FX lock for THB DevEx.
-- 5. Creator KYC profiles and Mochi Plus subscriptions.

ALTER TABLE wallets ADD COLUMN earned_pending INTEGER NOT NULL DEFAULT 0 CHECK (earned_pending >= 0);

CREATE TABLE IF NOT EXISTS creator_escrow_entries (
  id TEXT PRIMARY KEY,
  tx_group_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('gamepass', 'devproduct', 'private_server', 'shop_ugc', 'marketplace_asset')),
  ref_id TEXT NOT NULL,
  amount_coins INTEGER NOT NULL CHECK (amount_coins > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'released', 'reversed')),
  release_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  released_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_escrow_due ON creator_escrow_entries(status, release_at ASC);
CREATE INDEX IF NOT EXISTS idx_escrow_creator ON creator_escrow_entries(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_tx_group ON creator_escrow_entries(tx_group_id);

CREATE TABLE IF NOT EXISTS game_revenue_splits (
  game_id TEXT NOT NULL,
  beneficiary_id TEXT NOT NULL,
  share_bps INTEGER NOT NULL CHECK (share_bps > 0 AND share_bps <= 10000),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (game_id, beneficiary_id)
);

CREATE INDEX IF NOT EXISTS idx_game_splits_beneficiary ON game_revenue_splits(beneficiary_id);

ALTER TABLE game_product_purchases ADD COLUMN delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'granted', 'failed'));
ALTER TABLE game_product_purchases ADD COLUMN delivered_at TEXT;

CREATE INDEX IF NOT EXISTS idx_game_purchases_delivery ON game_product_purchases(game_id, buyer_id, product_type, delivery_status);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed',
  processed_at TEXT NOT NULL,
  UNIQUE(provider, event_id)
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_processed ON payment_webhook_events(processed_at DESC);

ALTER TABLE creator_payout_requests ADD COLUMN payout_thb_satang INTEGER NOT NULL DEFAULT 0;
ALTER TABLE creator_payout_requests ADD COLUMN fx_rate_satang_per_usd INTEGER NOT NULL DEFAULT 3500;

CREATE TABLE IF NOT EXISTS creator_kyc_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  full_name_masked TEXT NOT NULL,
  tax_country TEXT NOT NULL DEFAULT 'TH',
  id_last4 TEXT NOT NULL DEFAULT '',
  verified_at TEXT,
  reviewed_by TEXT,
  review_note TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kyc_status ON creator_kyc_profiles(status, updated_at ASC);

CREATE TABLE IF NOT EXISTS mochi_plus_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'promptpay', 'sandbox')),
  provider_sub_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled')),
  monthly_coins_grant INTEGER NOT NULL DEFAULT 450,
  current_period_end TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider, provider_sub_id)
);

CREATE INDEX IF NOT EXISTS idx_plus_subs_user ON mochi_plus_subscriptions(user_id, status);
