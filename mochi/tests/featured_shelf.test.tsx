// Featured shelf UI: honest when empty, restrained when curated, admin-only
// curation controls.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { FeaturedShelf } from '../src/components/shop/FeaturedShelf';
import { enClothing } from '../src/i18n/locales/enClothing';
import type { ShopItem } from '../src/api/shopTypes';

const item: ShopItem = {
  id: 'hat_featured', creatorId: 'c', slot: 'hat', name: 'Featured Hat',
  description: '', price: 0, status: 'approved', sales: 0,
  createdAt: '2026-12-19T00:00:00.000Z', updatedAt: '2026-12-19T00:00:00.000Z', featured: true
};
const candidate: ShopItem = { ...item, id: 'hat_other', name: 'Other Hat', featured: false };

function render(props: Partial<React.ComponentProps<typeof FeaturedShelf>> = {}) {
  return renderToString(React.createElement(FeaturedShelf, {
    featured: [], candidates: [], isAdmin: false, copy: enClothing, freeLabel: 'Free',
    onToggle: vi.fn(), ...props
  }));
}

describe('FeaturedShelf', () => {
  it('says the shelf is empty and never invents sample items', () => {
    const html = render();
    expect(html).toContain('data-testid="featured-empty"');
    expect(html).toContain('Nothing featured yet');
    expect(html).toContain('stays empty until something is chosen');
    expect(html).not.toContain('featured-hat_');
  });

  it('renders curated items without purchase controls', () => {
    const html = render({ featured: [item] });
    expect(html).toContain('data-testid="featured-hat_featured"');
    expect(html).toContain('Featured Hat');
    expect(html).not.toContain('featured-empty');
    expect(html).not.toContain('data-testid="buy-btn-');
  });

  it('shows curation controls only to admins', () => {
    const visitor = render({ candidates: [candidate] });
    expect(visitor).not.toContain('featured-curation');
    const admin = render({ candidates: [candidate], isAdmin: true });
    expect(admin).toContain('data-testid="feature-toggle-hat_other"');
    expect(admin).toContain('Feature');
  });
});
