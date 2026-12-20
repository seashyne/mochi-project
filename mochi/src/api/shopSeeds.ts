// Defense-in-depth guard for legacy seeded shop rows. Migration 0037 has been
// applied to the hosted D1, but this filter keeps a stale cache or an older
// deployment from showing the 21 creator-less demo items again.

import type { ShopItem } from './shopTypes';

export const SEED_CREATOR_ID = 'usr_admin_master_001';
export const SEED_CREATED_AT = ['2026-11-10T00:00:00.000Z', '2026-11-22T00:00:00Z'] as const;

export function isSeededShopItem(
  item: Pick<ShopItem, 'creatorId' | 'slot' | 'createdAt'>
): boolean {
  return item.creatorId === SEED_CREATOR_ID
    && item.slot !== 'theme'
    && SEED_CREATED_AT.includes(item.createdAt as (typeof SEED_CREATED_AT)[number]);
}
