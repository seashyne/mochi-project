// Create / Edit GamePass & Developer Product form, icon catalog, and Lua snippet helper.

import React from 'react';
import { Crown, Gem, Loader2, Rocket, Shield, Sparkles, Zap } from 'lucide-react';
import type { GameProduct, GameProductType } from '../../api/platformM30';

export const PRODUCT_ICON_OPTIONS = [
  { id: 'crown', label: 'Crown', Icon: Crown },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'zap', label: 'Boost', Icon: Zap },
  { id: 'shield', label: 'Shield', Icon: Shield },
  { id: 'gem', label: 'Gem', Icon: Gem },
  { id: 'rocket', label: 'Rocket', Icon: Rocket }
] as const;

export function renderProductIcon(iconId: string | undefined, className = 'w-4 h-4'): React.ReactNode {
  const match = PRODUCT_ICON_OPTIONS.find((item) => item.id === iconId) ?? PRODUCT_ICON_OPTIONS[1];
  const Icon = match.Icon;
  return <Icon className={className} aria-hidden="true" />;
}

export function buildLuaSnippet(product: GameProduct): string {
  if (product.productType === 'gamepass') {
    return [
      `-- GamePass: ${product.name} (${product.priceCoins} MC)`,
      `local PASS_ID = "${product.id}"`,
      `if MarketplaceService:UserOwnsGamePassAsync(player.UserId, PASS_ID) then`,
      `  -- Grant permanent VIP perk here`,
      `else`,
      `  MarketplaceService:PromptGamePassPurchase(player.UserId, PASS_ID)`,
      `end`
    ].join('\n');
  }
  return [
    `-- Developer Product: ${product.name} (${product.priceCoins} MC)`,
    `local PRODUCT_ID = "${product.id}"`,
    `MarketplaceService:PromptProductPurchase(player.UserId, PRODUCT_ID)`
  ].join('\n');
}

const inputCls =
  'w-full px-3 py-2 rounded-lg bg-studio-bg border border-studio-border text-xs text-studio-text placeholder-studio-muted focus:outline-none focus:border-studio-accent';

export interface StudioProductFormProps {
  editingId: string | null;
  productType: GameProductType;
  name: string;
  description: string;
  priceCoins: string;
  icon: string;
  creatorSharePercent: number;
  saving: boolean;
  onTypeChange: (type: GameProductType) => void;
  onNameChange: (val: string) => void;
  onDescriptionChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onIconChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const StudioProductForm: React.FC<StudioProductFormProps> = ({
  editingId, productType, name, description, priceCoins, icon,
  creatorSharePercent, saving, onTypeChange, onNameChange, onDescriptionChange, onPriceChange, onIconChange, onSubmit
}) => {
  const numericPrice = Math.max(0, Math.trunc(Number(priceCoins) || 0));
  const netEarn = Math.floor((numericPrice * creatorSharePercent) / 100);

  return (
    <form
      onSubmit={onSubmit}
      data-testid="studio-product-form"
      className="p-4 rounded-xl bg-studio-panel border border-studio-accent/40 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-xs font-bold text-studio-text">
          {editingId ? 'Edit Monetization Item' : 'New GamePass or Developer Product'}
        </h3>
        <span className="text-[11px] font-mono text-studio-accent">
          You earn {netEarn} MC / sale ({creatorSharePercent}%)
        </span>
      </div>

      {!editingId && (
        <div className="grid grid-cols-2 gap-2">
          {([
            ['gamepass', 'GamePass', 'Permanent one-time unlock (VIP, Speed Coil, Zone)'],
            ['devproduct', 'Developer Product', 'Repeatable consumable (Coins, Revive, Boost)']
          ] as const).map(([type, label, hint]) => (
            <button
              key={type}
              type="button"
              data-testid={`product-type-${type}`}
              onClick={() => onTypeChange(type)}
              className={`p-3 rounded-lg border text-start transition-studio-transform duration-fast ${
                productType === type
                  ? 'border-studio-accent bg-studio-accent/15 text-studio-text'
                  : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              <div className="text-xs font-bold">{label}</div>
              <div className="text-[10px] text-studio-muted mt-0.5">{hint}</div>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="sm:col-span-2 space-y-1 block">
          <span className="text-[11px] font-medium text-studio-muted">Item Name</span>
          <input
            required
            maxLength={64}
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="e.g. VIP Golden Wings or 500 Gem Pack"
            className={inputCls}
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-studio-muted">Price (Mochi Coins)</span>
          <input
            required
            type="number"
            min={1}
            max={1000000}
            value={priceCoins}
            onChange={(e) => onPriceChange(e.target.value)}
            className={`${inputCls} font-mono`}
          />
        </label>
      </div>

      <label className="space-y-1 block">
        <span className="text-[11px] font-medium text-studio-muted">Description</span>
        <input
          maxLength={300}
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="Explain what players receive in-game..."
          className={inputCls}
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-studio-muted me-1">Icon:</span>
          {PRODUCT_ICON_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              onClick={() => onIconChange(opt.id)}
              className={`p-2 rounded-lg border ${
                icon === opt.id
                  ? 'border-studio-accent bg-studio-accent/18 text-studio-accent'
                  : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              <opt.Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving || !name.trim()}
          data-testid="studio-product-submit-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-studio-accent text-studio-on-accent text-xs font-bold disabled:opacity-50"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{editingId ? 'Save Changes' : 'Publish Item'}</span>
        </button>
      </div>
    </form>
  );
};
