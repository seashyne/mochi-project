// Shop Item Grid Card with real cosmetic vector artwork, slot badge, MC price, and 3D Try-On / Purchase Actions

import React from 'react';
import { Coins, Check, Eye, Flag } from 'lucide-react';
import { ShopItem, CosmeticSlot } from '../../api/shopTypes';
import { ShopItemThumbnail } from './ShopItemThumbnail';

export interface ShopItemCardLabels {
  owned?: string;
  equip?: string;
  equipped?: string;
  free?: string;
  getFree?: string;
  buy?: string;
  tryOn?: string;
  report?: string;
}

export interface ShopItemCardProps {
  item: ShopItem;
  isOwned: boolean;
  isEquipped?: boolean;
  styleVariant?: string;
  accentColor?: string;
  labels?: ShopItemCardLabels;
  onBuy: (item: ShopItem) => void;
  onTryOn?: (item: ShopItem) => void;
  onEquip?: (item: ShopItem) => void;
  onReport?: (item: ShopItem) => void;
}

const SLOT_COLORS: Record<CosmeticSlot, string> = {
  hat: 'bg-cyan-500/12 text-cyan-700 border-cyan-500/30 dark:text-cyan-300',
  shirt: 'bg-blue-500/12 text-blue-700 border-blue-500/30 dark:text-blue-300',
  pants: 'bg-indigo-500/12 text-indigo-700 border-indigo-500/30 dark:text-indigo-300',
  face: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
  hair: 'bg-amber-500/12 text-amber-700 border-amber-500/30 dark:text-amber-300',
  back: 'bg-purple-500/12 text-purple-700 border-purple-500/30 dark:text-purple-300',
  skin: 'bg-teal-500/12 text-teal-700 border-teal-500/30 dark:text-teal-300',
  headDecal: 'bg-orange-500/12 text-orange-700 border-orange-500/30 dark:text-orange-300',
  wrist: 'bg-lime-500/12 text-lime-700 border-lime-500/30 dark:text-lime-300',
  waist: 'bg-pink-500/12 text-pink-700 border-pink-500/30 dark:text-pink-300',
  emote_pack: 'bg-sky-500/12 text-sky-700 border-sky-500/30 dark:text-sky-300',
  emote: 'bg-rose-500/12 text-rose-700 border-rose-500/30 dark:text-rose-300',
  theme: 'bg-fuchsia-500/12 text-fuchsia-700 border-fuchsia-500/30 dark:text-fuchsia-300'
};

export const ShopItemCard: React.FC<ShopItemCardProps> = ({
  item,
  isOwned,
  isEquipped,
  styleVariant,
  accentColor,
  labels,
  onBuy,
  onTryOn,
  onEquip,
  onReport
}) => {
  const badgeClass = SLOT_COLORS[item.slot] || 'bg-slate-500/10 text-slate-500 border-slate-500/25';

  return (
    <article
      data-testid={`shop-item-${item.id}`}
      className="group relative flex flex-col bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-3.5 hover:border-[color:var(--mochi-blue)] hover:-translate-y-0.5 transition-mochi-ui duration-base shadow-sm dark:shadow-lg"
    >
      {/* Visual Cosmetic Spotlight Stage */}
      <div className="relative w-full h-36 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] overflow-hidden mb-3">
        <ShopItemThumbnail
          itemId={item.assetKey || item.id}
          slot={item.slot}
          name={item.name}
          style={styleVariant ?? item.style ?? undefined}
          color={accentColor ?? item.color ?? undefined}
          thumbUrl={item.thumbKey}
        />

        <span
          className={`absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border ${badgeClass}`}
        >
          {item.slot}
        </span>

        {isOwned && (
          <span className="absolute top-2 end-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
            <Check className="w-3 h-3" aria-hidden="true" />
            <span>{labels?.owned ?? 'Owned'}</span>
          </span>
        )}

        {onTryOn && (
          <button
            type="button"
            onClick={() => onTryOn(item)}
            title={labels?.tryOn ?? '3D'}
            aria-label={`${labels?.tryOn ?? 'Try 3D'} ${item.name}`}
            className="absolute bottom-2 end-2 p-1.5 rounded-lg bg-tone-bg/75 backdrop-blur-sm border border-tone-border-light text-slate-200 hover:text-white hover:border-[color:var(--mochi-blue)] transition-colors"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        {onReport && (
          <button
            type="button"
            onClick={() => onReport(item)}
            title={labels?.report ?? 'Report'}
            aria-label={`${labels?.report ?? 'Report'} ${item.name}`}
            data-testid={`report-btn-${item.id}`}
            className="absolute bottom-2 start-2 p-1.5 rounded-lg bg-tone-bg/75 backdrop-blur-sm border border-tone-border-light text-tone-text-muted hover:text-rose-500 hover:border-rose-500/60 transition-colors"
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Item Info */}
      <div className="flex-1 space-y-1 mb-3">
        <h3 className="font-bold text-sm text-[color:var(--mochi-text)] truncate" title={item.name}>
          {item.name}
        </h3>
        <p className="text-xs leading-relaxed text-[color:var(--mochi-text-sub)] line-clamp-2 min-h-[2.25rem]">
          {item.description || ''}
        </p>
      </div>

      {/* Price & Primary Action */}
      <div className="pt-2.5 border-t border-[color:var(--mochi-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
          <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{item.price === 0 ? (labels?.free ?? 'Free') : `${item.price} MC`}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {isOwned ? (
            onEquip && (
              <button
                type="button"
                onClick={() => onEquip(item)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isEquipped
                    ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'mochi-btn-secondary'
                }`}
              >
                {isEquipped ? (labels?.equipped ?? 'Equipped') : (labels?.equip ?? 'Equip')}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => onBuy(item)}
              data-testid={`buy-btn-${item.id}`}
              className="mochi-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold"
            >
              {item.price === 0 ? (labels?.getFree ?? 'Get Free') : (labels?.buy ?? 'Buy')}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
