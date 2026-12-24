// Seeded shop rows must not appear in the web shop until migration 0037
// has been applied to the hosted D1 database.

import { describe, it, expect } from 'vitest';
import { ShopApi } from '../src/api/shop';
import { isSeededShopItem } from '../src/api/shopSeeds';
import type { ApiClient } from '../src/api/client';
import type { ShopItem } from '../src/api/shopTypes';

function item(id: string, overrides: Partial<ShopItem> = {}): ShopItem {
  return {
    id,
    creatorId: 'usr_creator_real',
    slot: 'hat',
    name: id,
    description: null,
    price: 0,
    status: 'approved',
    sales: 0,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
    ...overrides
  };
}

describe('shop seed guard', () => {
  it('matches only the original seed creator, timestamps and non-theme slots', () => {
    expect(isSeededShopItem(item('x', {
      creatorId: 'usr_admin_master_001',
      createdAt: '2026-11-22T00:00:00Z'
    }))).toBe(true);
    expect(isSeededShopItem(item('x', {
      creatorId: 'usr_admin_master_001',
      createdAt: '2026-11-22T00:00:00Z',
      slot: 'theme'
    }))).toBe(false);
    expect(isSeededShopItem(item('x'))).toBe(false);
    expect(isSeededShopItem(item('x', {
      creatorId: 'usr_admin_master_001',
      createdAt: '2026-12-01T00:00:00.000Z'
    }))).toBe(false);
  });

  it('filters seeded rows from listItems but keeps real creator items', async () => {
    const seeded = item('back_wings', {
      creatorId: 'usr_admin_master_001',
      createdAt: '2026-11-22T00:00:00Z',
      slot: 'back'
    });
    const real = item('ugc_hat_1');
    const client = {
      get: async () => ({ success: true, items: [seeded, real] })
    } as unknown as ApiClient;

    const items = await new ShopApi(client).listItems();
    expect(items).toEqual([real]);
  });
});
