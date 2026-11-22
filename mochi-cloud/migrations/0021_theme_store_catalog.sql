-- Migration 0021: Theme Store catalog items
-- Seeds curated platform UI themes into shop_items (slot = 'theme') so players can
-- purchase, own in D1 inventory, and equip themes across the portal and player app.

INSERT OR IGNORE INTO shop_items
  (id, creator_id, slot, name, description, price, status, asset_key, thumb_key, sales, created_at, updated_at)
VALUES
  ('theme_obsidian_dark', 'usr_admin_master_001', 'theme', 'Obsidian Dark',
   'Default eye-friendly deep obsidian theme with calm royal blue highlights.',
   0, 'approved', 'theme_obsidian_dark', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_quartz_light', 'usr_admin_master_001', 'theme', 'Quartz Light',
   'Crisp daylight quartz workspace with high-contrast ink and clean borders.',
   0, 'approved', 'theme_quartz_light', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_cyber_neon', 'usr_admin_master_001', 'theme', 'Cyber Neon',
   'Midnight synth deck illuminated by electric cyan and deep ultraviolet accents.',
   45, 'approved', 'theme_cyber_neon', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_nordic_frost', 'usr_admin_master_001', 'theme', 'Nordic Frost',
   'Airy arctic daylight theme with glacial ice surfaces and crisp ocean blue accents.',
   50, 'approved', 'theme_nordic_frost', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_sakura_mochi', 'usr_admin_master_001', 'theme', 'Sakura Mochi',
   'Velvet twilight plum paired with blossom pink accents and warm mochi highlights.',
   55, 'approved', 'theme_sakura_mochi', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_emerald_matrix', 'usr_admin_master_001', 'theme', 'Emerald Forest',
   'Deep nocturnal pine surfaces paired with glowing jade and mint telemetry accents.',
   60, 'approved', 'theme_emerald_matrix', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_sunset_synth', 'usr_admin_master_001', 'theme', 'Sunset Synth',
   'Warm twilight violet horizon with coral-rose and golden sunset gradients.',
   75, 'approved', 'theme_sunset_synth', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z'),
  ('theme_royal_gold', 'usr_admin_master_001', 'theme', 'Royal Gold',
   'Luxury obsidian charcoal trimmed with warm brushed gold and amber highlights.',
   95, 'approved', 'theme_royal_gold', NULL, 0, '2026-11-20T00:00:00.000Z', '2026-11-20T00:00:00.000Z');
