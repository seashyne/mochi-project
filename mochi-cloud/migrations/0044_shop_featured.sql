-- Migration 0044: featured shelf for the creator catalog.
-- An item is featured only when an administrator explicitly curates it; the
-- shelf is empty until then and says so instead of filling itself with samples.
ALTER TABLE shop_items ADD COLUMN featured INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_shop_items_featured ON shop_items(featured, status);
