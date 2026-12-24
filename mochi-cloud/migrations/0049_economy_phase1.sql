-- Migration 0049: Phase 1 Economy Hardening
-- 1. Separates non-cashable promo coins from purchased coins on wallets.
-- 2. Adds bucket/entry_type/idempotency/tx_group columns to coin_ledger.
-- 3. Adds platform_revenue_ledger to track platform fees across all surfaces.
-- 4. Adds revenue split columns on marketplace_purchases.

ALTER TABLE wallets ADD COLUMN promo_balance INTEGER NOT NULL DEFAULT 0 CHECK (promo_balance >= 0);
ALTER TABLE wallets ADD COLUMN purchased_balance INTEGER NOT NULL DEFAULT 0 CHECK (purchased_balance >= 0);
ALTER TABLE wallets ADD COLUMN frozen_balance INTEGER NOT NULL DEFAULT 0 CHECK (frozen_balance >= 0);

-- Backfill existing wallets safely:
-- Paid top-ups go into purchased_balance (capped by spendable balance);
-- any remaining non-earned balance (e.g. welcome starter bonus) becomes promo_balance
-- so free bonuses can never be laundered into cashable earned_balance via DevEx.
UPDATE wallets
   SET purchased_balance = MIN(
         MAX(0, balance - earned_balance),
         COALESCE((
           SELECT SUM(o.coins_amount)
             FROM coin_topup_orders o
            WHERE o.user_id = wallets.user_id AND o.status = 'paid'
         ), 0)
       );

UPDATE wallets
   SET promo_balance = MAX(0, balance - earned_balance - purchased_balance);

ALTER TABLE coin_ledger ADD COLUMN bucket TEXT NOT NULL DEFAULT 'purchased';
ALTER TABLE coin_ledger ADD COLUMN entry_type TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE coin_ledger ADD COLUMN idempotency_key TEXT;
ALTER TABLE coin_ledger ADD COLUMN tx_group_id TEXT;
ALTER TABLE coin_ledger ADD COLUMN counterparty_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_coin_ledger_idempotency
  ON coin_ledger(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_coin_ledger_tx_group
  ON coin_ledger(tx_group_id)
  WHERE tx_group_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS platform_revenue_ledger (
  id TEXT PRIMARY KEY,
  tx_group_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('gamepass', 'devproduct', 'private_server', 'shop_ugc', 'marketplace_asset')),
  ref_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  gross_coins INTEGER NOT NULL CHECK (gross_coins >= 0),
  promo_used INTEGER NOT NULL DEFAULT 0 CHECK (promo_used >= 0),
  cash_used INTEGER NOT NULL DEFAULT 0 CHECK (cash_used >= 0),
  creator_payout INTEGER NOT NULL DEFAULT 0 CHECK (creator_payout >= 0),
  platform_fee INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  creator_share_bps INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_rev_source ON platform_revenue_ledger(source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_rev_creator ON platform_revenue_ledger(creator_id, created_at DESC);

ALTER TABLE marketplace_purchases ADD COLUMN creator_payout INTEGER NOT NULL DEFAULT 0;
ALTER TABLE marketplace_purchases ADD COLUMN platform_fee INTEGER NOT NULL DEFAULT 0;
ALTER TABLE marketplace_purchases ADD COLUMN promo_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE marketplace_purchases ADD COLUMN cash_used INTEGER NOT NULL DEFAULT 0;
