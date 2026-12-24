// Creator funnel: empty slots and an empty shop point at the real Outfit
// Studio route instead of showing dead-end placeholders.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { AvatarCatalogPicker } from '../src/components/avatar/AvatarCatalogPicker';
import { OutfitDraftPanel } from '../src/components/avatar/OutfitDraftPanel';
import { openOutfitStudio, OUTFIT_STUDIO_PATH } from '../src/routes/outfitRouting';
import { enClothing } from '../src/i18n/locales/enClothing';
import { DEFAULT_STARTER_PALETTE } from '../src/engine/avatar/clothingStarters';

const render = (node: React.ReactElement) =>
  renderToString(React.createElement(I18nProvider, { initialLocale: 'en' }, node));

describe('Outfit Studio entry points', () => {
  it('offers a paint CTA only for an empty shirt slot', () => {
    const empty = render(React.createElement(AvatarCatalogPicker, {
      kind: 'shirt', items: [], selectedId: '', onSelect: vi.fn()
    }));
    expect(empty).toContain('data-testid="avatar-catalog-empty-shirt"');
    expect(empty).toContain('Nothing published for this slot yet');
    expect(empty).toContain('Paint your own');

    const hat = render(React.createElement(AvatarCatalogPicker, {
      kind: 'hat', items: [], selectedId: '', onSelect: vi.fn()
    }));
    expect(hat).toContain('Nothing published for this slot yet');
    expect(hat).not.toContain('Paint your own');

    const skin = render(React.createElement(AvatarCatalogPicker, {
      kind: 'skin', items: [], selectedId: '', onSelect: vi.fn()
    }));
    expect(skin).toContain('Full-body skin');
    expect(skin).toContain('Paint your own');

    const decal = render(React.createElement(AvatarCatalogPicker, {
      kind: 'headDecal', items: [], selectedId: '', onSelect: vi.fn()
    }));
    expect(decal).toContain('Face &amp; head decals');
    expect(decal).toContain('Paint your own');

    const filled = render(React.createElement(AvatarCatalogPicker, {
      kind: 'shirt',
      items: [{ id: 'shirt_1', kind: 'shirt', name: 'Owned Shirt', style: 'tee', color: '#fff' }] as never,
      selectedId: '', onSelect: vi.fn()
    }));
    expect(filled).not.toContain('avatar-catalog-empty-shirt');
  });

  it('shows the starter palette and all five patterns in the draft panel', () => {
    const html = render(React.createElement(OutfitDraftPanel, {
      slot: 'shirt', artwork: null, error: null, copy: enClothing,
      onFile: vi.fn(), onDownloadTemplate: vi.fn(),
      palette: DEFAULT_STARTER_PALETTE, onPaletteChange: vi.fn(), onStarter: vi.fn()
    }));
    expect(html).toContain('data-testid="outfit-starters"');
    for (const id of ['solid', 'stripes', 'checker', 'gradient', 'colorBlock']) {
      expect(html).toContain(`data-testid="outfit-starter-${id}"`);
    }
    expect(html).toContain('Base colour');
    expect(html).toContain('Accent colour');
  });

  it('opens the studio route without a browser by still notifying the caller', () => {
    const navigate = vi.fn();
    openOutfitStudio(navigate);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(OUTFIT_STUDIO_PATH).toBe('/avatar/outfits');
  });
});
