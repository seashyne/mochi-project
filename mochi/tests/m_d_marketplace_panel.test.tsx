// M-D Studio surface: the marketplace panel renders listings and the quota
// strip, and the insert flow (shared helper) buys when needed, resolves the
// access id to a URL and hands a model preset to the scene.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioMarketplacePanel, insertListingModel } from '../src/components/studio/assets/StudioMarketplacePanel';
import { I18nProvider } from '../src/i18n/context';
import { marketplaceApi } from '../src/api/marketplace';
import type { AccessKeyRecord } from '../src/api/assetLibrary';
import type { MarketplaceListing } from '../src/api/marketplace';
import type { StudioObject } from '../src/engine/studio/types';

vi.mock('../src/api/marketplace', () => ({
  marketplaceApi: {
    list: vi.fn(),
    buy: vi.fn(),
    recordUse: vi.fn(),
    quota: vi.fn()
  }
}));

const listing = {
  id: 'mk_1',
  fileId: 'fil_1',
  sellerId: 'usr_seller',
  title: 'Low Poly Tree',
  description: '',
  tags: '',
  kind: 'model',
  license: 'mochi-free' as const,
  priceCoins: 0,
  pinnedVersionId: null,
  status: 'active' as const,
  usesCount: 3,
  createdAt: '2026-12-16T00:00:00Z',
  updatedAt: '2026-12-16T00:00:00Z'
} satisfies MarketplaceListing;

const quota = {
  userId: 'usr_u',
  storageBytesLimit: 1073741824,
  uploadsPerDay: 500,
  storageBytesUsed: 2048,
  uploadsToday: 2
};

const ACCESS_ID = 'acc_0123456789abcdef0123';

function keysOf(...records: Array<{ fileId: string; status?: string }>): { keys: AccessKeyRecord[] } {
  return {
    keys: records.map((r, i) => ({
      accessId: `${ACCESS_ID.slice(0, -1)}${i}`,
      fileId: r.fileId,
      ownerId: 'usr_u',
      status: (r.status ?? 'ready') as AccessKeyRecord['status'],
      createdAt: '2026-12-16T00:00:00Z'
    }))
  };
}

describe('StudioMarketplacePanel (render)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the shell and the loading/empty state server-side', () => {
    vi.mocked(marketplaceApi.list).mockResolvedValue([]);
    const html = renderToString(
      <I18nProvider initialLocale="en">
        <StudioMarketplacePanel token="session-token" onAddObject={() => {}} />
      </I18nProvider>
    );
    expect(html).toContain('studio-marketplace-panel');
    expect(html).toContain('Search marketplace');
    expect(html).toContain('No listings yet.');
    const thaiHtml = renderToString(
      <I18nProvider initialLocale="th">
        <StudioMarketplacePanel token="session-token" onAddObject={() => {}} />
      </I18nProvider>
    );
    expect(thaiHtml).toContain('ค้นหามาร์เก็ตเพลส');
    expect(thaiHtml).toContain('ยังไม่มีรายการ');
  });
});

describe('insertListingModel (flow)', () => {
  it('inserts without buying when the grant already exists', async () => {
    const buy = vi.fn().mockResolvedValue(true);
    const onAddObject = vi.fn();
    const result = await insertListingModel(
      listing,
      {
        sessionToken: 'session-token',
        listAccessKeys: vi.fn().mockResolvedValue(keysOf({ fileId: 'fil_1' })),
        buy,
        recordUse: vi.fn().mockResolvedValue(undefined),
        resolve: vi.fn().mockResolvedValue('https://access-assets.example/tree.glb')
      },
      onAddObject
    );
    expect(result).toEqual({ ok: true });
    expect(buy).not.toHaveBeenCalled();
    expect(onAddObject).toHaveBeenCalledTimes(1);
    const [type, preset] = onAddObject.mock.calls[0] as ['model', StudioObject];
    expect(type).toBe('model');
    expect(preset.type).toBe('model');
    expect(preset.assetAccessId).toBeTruthy();
    expect(preset.assetUrl).toBe('https://access-assets.example/tree.glb');
  });

  it('buys first when no grant exists, then inserts', async () => {
    const buy = vi.fn().mockResolvedValue(true);
    const listAccessKeys = vi
      .fn()
      .mockResolvedValueOnce(keysOf({ fileId: 'fil_other' }))
      .mockResolvedValueOnce(keysOf({ fileId: 'fil_1' }));
    const onAddObject = vi.fn();
    const result = await insertListingModel(
      listing,
      {
        sessionToken: 'session-token',
        listAccessKeys,
        buy,
        recordUse: vi.fn().mockResolvedValue(undefined),
        resolve: vi.fn().mockResolvedValue('https://x/tree.glb')
      },
      onAddObject
    );
    expect(result).toEqual({ ok: true });
    expect(buy).toHaveBeenCalledWith('mk_1', 'session-token');
    expect(onAddObject).toHaveBeenCalledTimes(1);
  });

  it('reports a purchase failure without inserting', async () => {
    const onAddObject = vi.fn();
    const result = await insertListingModel(
      listing,
      {
        sessionToken: 'session-token',
        listAccessKeys: vi.fn().mockResolvedValue(keysOf({ fileId: 'fil_other' })),
        buy: vi.fn().mockResolvedValue(false),
        recordUse: vi.fn().mockResolvedValue(undefined),
        resolve: vi.fn().mockResolvedValue(null)
      },
      onAddObject
    );
    expect(result).toEqual({ ok: false, reason: 'purchase' });
    expect(onAddObject).not.toHaveBeenCalled();
  });

  it('reports a url failure when the id does not resolve', async () => {
    const onAddObject = vi.fn();
    const result = await insertListingModel(
      listing,
      {
        sessionToken: 'session-token',
        listAccessKeys: vi.fn().mockResolvedValue(keysOf({ fileId: 'fil_1' })),
        buy: vi.fn().mockResolvedValue(true),
        recordUse: vi.fn().mockResolvedValue(undefined),
        resolve: vi.fn().mockResolvedValue(null)
      },
      onAddObject
    );
    expect(result).toEqual({ ok: false, reason: 'url' });
    expect(onAddObject).not.toHaveBeenCalled();
  });
});
