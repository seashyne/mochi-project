-- Migration 0029: M34 Real-Money Coin Top-Up Orders & Creator DevEx Payout Requests.

CREATE TABLE IF NOT EXISTS coin_topup_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pack_id TEXT NOT NULL,
  coins_amount INTEGER NOT NULL CHECK(coins_amount > 0),
  amount_usd_cents INTEGER NOT NULL CHECK(amount_usd_cents > 0),
  amount_thb_satang INTEGER NOT NULL CHECK(amount_thb_satang > 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK(currency IN ('USD', 'THB')),
  provider TEXT NOT NULL CHECK(provider IN ('stripe', 'promptpay', 'sandbox')),
  provider_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'failed', 'refunded')),
  created_at TEXT NOT NULL,
  paid_at TEXT,
  UNIQUE(provider, provider_ref)
);

CREATE INDEX IF NOT EXISTS idx_topup_orders_user ON coin_topup_orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS creator_payout_requests (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  coins_requested INTEGER NOT NULL CHECK(coins_requested >= 1000),
  payout_usd_cents INTEGER NOT NULL CHECK(payout_usd_cents > 0),
  destination_method TEXT NOT NULL CHECK(destination_method IN ('promptpay', 'bank', 'paypal')),
  destination_masked TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'paid')),
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payout_creator ON creator_payout_requests(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_status ON creator_payout_requests(status, created_at ASC);
