// Player-facing report button + dialog for wearable assets (Phase 1 follow-up).

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ShopItemCard } from '../src/components/shop/ShopItemCard';
import { AssetReportDialog } from '../src/components/shop/AssetReportDialog';
import { AssetReportApi } from '../src/api/assetReports';
import { enClothing } from '../src/i18n/locales/enClothing';
import { thClothing } from '../src/i18n/locales/thClothing';
import { jaClothing } from '../src/i18n/locales/jaClothing';
import { zhClothing } from '../src/i18n/locales/zhClothing';
import { idClothing } from '../src/i18n/locales/idClothing';
import type { ClothingTranslations } from '../src/i18n/clothingTypes';
import type { ShopItem } from '../src/api/shopTypes';

const allClothingLabels: Record<'en' | 'th' | 'ja' | 'zh' | 'id', ClothingTranslations> = {
  en: enClothing, th: thClothing, ja: jaClothing, zh: zhClothing, id: idClothing
};

function labelsFor(clothing: ClothingTranslations) {
  return {
    title: clothing.reportTitle,
    intro: clothing.reportIntro,
    whyLabel: clothing.reportWhyLabel,
    whyOptions: {
      inappropriate: clothing.reportWhyInappropriate,
      stolen_art: clothing.reportWhyStolenArt,
      spam: clothing.reportWhySpam,
      bug: clothing.reportWhyBug,
      other: clothing.reportWhyOther
    },
    detailsLabel: clothing.reportDetailsLabel,
    placeholder: clothing.reportDetailsPlaceholder,
    submit: clothing.reportSubmit,
    submitting: clothing.reportSubmitting,
    cancel: clothing.reportCancel,
    close: clothing.reportClose,
    signIn: clothing.reportSignIn,
    errorShort: clothing.reportErrorShort,
    errorGeneric: clothing.reportErrorGeneric
  };
}

const item: ShopItem = {
  id: 'hat_report_me',
  creatorId: 'usr_creator_01',
  slot: 'hat',
  name: 'Report Me Hat',
  description: 'Test hat',
  price: 0,
  status: 'approved',
  sales: 0,
  createdAt: '2026-12-19T00:00:00.000Z',
  updatedAt: '2026-12-19T00:00:00.000Z'
};

describe('ShopItemCard report affordance', () => {
  it('shows a report button only when onReport is provided', () => {
    const withReport = renderToString(
      React.createElement(ShopItemCard, {
        item, isOwned: false, labels: { report: 'Report' }, onBuy: vi.fn(), onReport: vi.fn()
      })
    );
    expect(withReport).toContain('data-testid="report-btn-hat_report_me"');
    expect(withReport).toContain('aria-label="Report Report Me Hat"');

    const withoutReport = renderToString(
      React.createElement(ShopItemCard, { item, isOwned: false, onBuy: vi.fn() })
    );
    expect(withoutReport).not.toContain('report-btn-');
  });
});

describe('AssetReportDialog', () => {
  it('renders nothing without an item and the form with a signed-in user', () => {
    expect(renderToString(React.createElement(AssetReportDialog, {
      item: null, token: 't', labels: labelsFor(allClothingLabels.en), onClose: vi.fn()
    }))).toBe('');

    const html = renderToString(
      React.createElement(AssetReportDialog, {
        item, token: 't', labels: labelsFor(allClothingLabels.en), onClose: vi.fn()
      })
    );
    expect(html).toContain('data-testid="asset-report-dialog"');
    expect(html).toContain('Report this item');
    expect(html).toContain('Inappropriate content');
    expect(html).toContain('Stolen artwork');
    expect(html).toContain('data-testid="asset-report-submit"');
  });

  it('asks a signed-out visitor to sign in instead of showing the form', () => {
    const html = renderToString(
      React.createElement(AssetReportDialog, {
        item, token: null, labels: labelsFor(allClothingLabels.en), onClose: vi.fn()
      })
    );
    expect(html).toContain('Sign in to report items');
    expect(html).not.toContain('asset-report-submit');
  });

  it('renders the dialog in all five languages with their own copy', () => {
    for (const lang of ['en', 'th', 'ja', 'zh', 'id'] as const) {
      const html = renderToString(
        React.createElement(AssetReportDialog, {
          item, token: 't', labels: labelsFor(allClothingLabels[lang]), onClose: vi.fn()
        })
      );
      expect(html).toContain(labelsFor(allClothingLabels[lang]).title);
      expect(html).toContain(labelsFor(allClothingLabels[lang]).submit);
    }
    const unique = new Set(Object.values(allClothingLabels).map(labelsFor).map((l) => l.submit));
    expect(unique.size).toBe(5);
  });
});

describe('AssetReportApi', () => {
  it('posts the payload to the report endpoint and normalizes the reply', async () => {
    const post = vi.fn().mockResolvedValue({ success: true, report: { id: 'rep_1', status: 'open', createdAt: '2026-12-19T00:00:00.000Z' } });
    const api = new AssetReportApi({ post, getToken: () => 'tok' } as never);
    const created = await api.submit({ assetId: 'hat_report_me', why: 'stolen_art', description: 'Copied from another creator' });
    expect(post).toHaveBeenCalledWith(
      '/api/v1/avatar-assets/reports',
      { assetId: 'hat_report_me', why: 'stolen_art', description: 'Copied from another creator' },
      { headers: {} }
    );
    expect(created).toEqual({ id: 'rep_1', status: 'open', createdAt: '2026-12-19T00:00:00.000Z' });
  });
});
