-- Migration 0022: Align untouched starter wallet rows with users.coins
UPDATE wallets
SET balance = (SELECT coins FROM users WHERE users.id = wallets.user_id)
WHERE balance = 100
  AND EXISTS (
    SELECT 1 FROM users WHERE users.id = wallets.user_id AND users.coins != 100
  )
  AND (SELECT COUNT(*) FROM coin_ledger WHERE coin_ledger.user_id = wallets.user_id) <= 1;
