// Curated featured shelf. It shows only items an administrator explicitly
// selected and says plainly when nothing has been chosen - never sample rows.

import React from 'react';
import { Sparkles, Star } from 'lucide-react';
import type { ShopItem } from '../../api/shopTypes';
import type { ClothingTranslations } from '../../i18n/clothingTypes';
import { ShopItemThumbnail } from './ShopItemThumbnail';

export interface FeaturedShelfProps {
  featured: ShopItem[];
  candidates: ShopItem[];
  isAdmin: boolean;
  copy: ClothingTranslations;
  freeLabel: string;
  busyId?: string | null;
  onCreateOutfit?: () => void;
  onToggle: (item: ShopItem, featured: boolean) => void;
}

export const FeaturedShelf: React.FC<FeaturedShelfProps> = ({
  featured, candidates, isAdmin, copy, freeLabel, busyId, onCreateOutfit, onToggle
}) => (
  <section className="space-y-2.5" data-testid="featured-shelf">
    <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
      <Sparkles className="w-3.5 h-3.5 text-[color:var(--mochi-blue)]" aria-hidden="true" />
      {copy.featuredTitle}
    </h2>

    {featured.length === 0 ? (
      <div className="mochi-empty flex flex-wrap items-center justify-between gap-3" data-testid="featured-empty">
        <div className="space-y-1">
          <p className="text-sm font-bold text-[color:var(--mochi-text)]">{copy.featuredEmpty}</p>
          <p className="text-xs text-tone-text-sub">{copy.featuredEmptyHint}</p>
        </div>
        {onCreateOutfit && (
          <button type="button" onClick={onCreateOutfit} className="mochi-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold">
            {copy.createFirstItem}
          </button>
        )}
      </div>
    ) : (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {featured.slice(0, 4).map((item) => (
          <div key={item.id} className="mochi-card-soft rounded-xl border border-[color:var(--mochi-border)] p-2 flex items-center gap-2 min-w-0" data-testid={`featured-${item.id}`}>
            <span className="w-10 h-10 rounded-lg border border-[color:var(--mochi-border)] overflow-hidden shrink-0">
              <ShopItemThumbnail itemId={item.assetKey || item.id} slot={item.slot} name={item.name} style={item.style ?? undefined} color={item.color ?? undefined} size="sm" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold truncate" title={item.name}>{item.name}</span>
              <span className="block text-[10px] font-mono text-amber-600 dark:text-amber-400">{item.price === 0 ? freeLabel : `${item.price} MC`}</span>
            </span>
          </div>
        ))}
      </div>
    )}

    {isAdmin && candidates.length > 0 && (
      <div className="rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3 space-y-2" data-testid="featured-curation">
        <p className="text-xs font-bold text-[color:var(--mochi-text)]">{copy.curationTitle}</p>
        <div className="flex flex-wrap gap-1.5">
          {candidates.slice(0, 12).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busyId === item.id}
              onClick={() => onToggle(item, !item.featured)}
              data-testid={`feature-toggle-${item.id}`}
              aria-pressed={Boolean(item.featured)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold disabled:opacity-50 ${
                item.featured ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : 'mochi-btn-secondary'
              }`}
            >
              <Star className="w-3 h-3" aria-hidden="true" />
              <span className="max-w-28 truncate">{item.name}</span>
              <span className="opacity-70">{item.featured ? copy.unfeatureAction : copy.featureAction}</span>
            </button>
          ))}
        </div>
      </div>
    )}
  </section>
);
