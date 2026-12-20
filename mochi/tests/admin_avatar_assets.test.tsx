// Admin avatar asset moderation client and portal tab tests.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { ApiClient } from '../src/api/client';
import {
  AdminAvatarAssetsApi,
  normalizeAdminAvatarAsset
} from '../src/api/adminAssets';
import { AdminAvatarAssetsTab } from '../src/components/admin/AdminAvatarAssetsTab';
import { I18nProvider } from '../src/i18n/context';
import { bundledCatalog } from '../src/i18n/registry';
import type { Language } from '../src/i18n/types';

const ROOT = path.resolve(__dirname, '..');

describe('Admin avatar asset moderation client', () => {
  let mockFetch: ReturnType<typeof vi.fn>;
  let api: AdminAvatarAssetsApi;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    api = new AdminAvatarAssetsApi(new ApiClient({
      baseUrl: 'https://api.tonnam.online',
      authToken: 'test-admin-jwt'
    }));
  });

  function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  it('normalizes snake_case registry rows across render types and statuses', () => {
    const row = normalizeAdminAvatarAsset({
      asset_id: 'hat_creator_01',
      access_id: 'acc_1',
      slot: 'hat',
      kind: 'hat',
      display_name: 'Creator Cap',
      render_type: 'glb',
      primitive_style: null,
      color: null,
      status: 'delisted',
      created_at: '2026-12-18T00:00:00.000Z'
    });
    expect(row).toMatchObject({
      assetId: 'hat_creator_01',
      accessId: 'acc_1',
      renderType: 'glb',
      status: 'delisted',
      updatedAt: ''
    });
    expect(normalizeAdminAvatarAsset({ render_type: 'texture', status: 'blocked' }).renderType).toBe('texture');
    expect(normalizeAdminAvatarAsset({ status: 'nonsense' }).status).toBe('active');
  });

  it('lists assets with status, slot and paging query parameters', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({
      ok: true,
      items: [{ asset_id: 'hat_1', slot: 'hat', status: 'active', render_type: 'primitive' }],
      total: 1,
      page: 2,
      limit: 10
    }));
    const res = await api.list({ status: 'delisted', slot: 'hat', query: 'cap', page: 2, limit: 10 });
    expect(res.total).toBe(1);
    expect(res.items[0].assetId).toBe('hat_1');
    const [url] = mockFetch.mock.calls[0] as [string];
    expect(url).toContain('/api/v1/admin/avatar-assets?');
    expect(url).toContain('status=delisted');
    expect(url).toContain('slot=hat');
    expect(url).toContain('query=cap');
    expect(url).toContain('page=2');
  });

  it('sends a PATCH with status and reason when blocking an asset', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({
      ok: true,
      asset: { asset_id: 'hat_1', status: 'blocked', slot: 'hat' }
    }));
    const res = await api.setStatus('hat_1', 'blocked', 'inappropriate artwork');
    expect(res.asset.status).toBe('blocked');
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.tonnam.online/api/v1/admin/avatar-assets/hat_1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ status: 'blocked', reason: 'inappropriate artwork' });
  });
});

describe('Admin avatar assets portal tab', () => {
  const langs: Language[] = ['th', 'en', 'ja', 'zh', 'id'];

  it('renders the moderation panel with localized copy in every language', () => {
    for (const lang of langs) {
      const html = renderToString(
        <I18nProvider initialLocale={lang}>
          <AdminAvatarAssetsTab api={{
            list: async () => ({ ok: true, items: [], total: 0, page: 1, limit: 15 }),
            setStatus: async (_id: string, status: 'active' | 'delisted' | 'blocked') => ({
              ok: true,
              asset: normalizeAdminAvatarAsset({ asset_id: _id, status, slot: 'hat' })
            })
          }} />
        </I18nProvider>
      );
      const copy = bundledCatalog(lang).admin;
      expect(html).toContain('data-testid="admin-avatar-assets"');
      expect(html).toContain(copy.assetsTitle);
      expect(html).toContain(copy.assetSlotAll);
      expect(html).toContain(copy.assetStatusBlocked);
    }
  });

  it('keeps new copy in the admin domain for all five languages', () => {
    const typeFile = fs.readFileSync(path.join(ROOT, 'src/i18n/adminTypes.ts'), 'utf8');
    for (const key of ['tabAssets', 'assetActionBlock', 'assetBlockedReasonRequired', 'assetPageLabel']) {
      expect(typeFile).toContain(`${key}: string`);
    }
    for (const lang of langs) {
      const dict = bundledCatalog(lang).admin as unknown as Record<string, string>;
      for (const key of ['tabAssets', 'assetActionDelist', 'assetActionBlock', 'assetEmpty', 'assetNext']) {
        expect(typeof dict[key], `${lang}.admin.${key}`).toBe('string');
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
