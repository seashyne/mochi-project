// Extracted 3D Try-On and Purchase Confirmation modals for ShopPage (keeps ShopPage <= 300 lines).

import React, { Suspense } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { ShopItem } from '../../api/shopTypes';
import type { ResolvedAccessories, UserAvatar } from '../../api/types';
import { DEFAULT_AVATAR_COLORS } from '../../engine/avatar/avatarBuilder';

const AvatarPreviewCanvas = React.lazy(() =>
  import('../avatar/AvatarPreviewCanvas').then((m) => ({ default: m.AvatarPreviewCanvas }))
);

export interface ShopActionModalsProps {
  avatar: UserAvatar | null;
  tryOnItem: ShopItem | null;
  tryOnAccessories: ResolvedAccessories;
  ownedTryOn: boolean;
  selectedBuyItem: ShopItem | null;
  isPurchasing: boolean;
  purchaseError: string | null;
  labels: {
    tryOn3d: string; closePreview: string; free: string; getFree: string;
    buy: string; confirmTitle: string; cancel: string; purchasing: string; confirmBtn: string;
  };
  onCloseTryOn: () => void;
  onBuyFromTryOn: (item: ShopItem) => void;
  onCloseBuy: () => void;
  onConfirmPurchase: () => void;
}

export const ShopActionModals: React.FC<ShopActionModalsProps> = ({
  avatar, tryOnItem, tryOnAccessories, ownedTryOn, selectedBuyItem,
  isPurchasing, purchaseError, labels, onCloseTryOn, onBuyFromTryOn, onCloseBuy, onConfirmPurchase
}) => (
  <>
    {tryOnItem && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
        <div className="w-full max-w-md bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[color:var(--mochi-text)]">{tryOnItem.name}</h3>
              <p className="text-xs text-[color:var(--mochi-text-sub)]">{labels.tryOn3d}</p>
            </div>
            <button type="button" onClick={onCloseTryOn} aria-label={labels.closePreview} className="p-1.5 rounded-lg text-[color:var(--mochi-text-sub)] hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="rounded-xl border border-[color:var(--mochi-border)] bg-gradient-to-b from-slate-900 to-[#090b10] overflow-hidden">
            <Suspense fallback={<div className="h-64 flex items-center justify-center text-xs text-slate-400">3D...</div>}>
              <AvatarPreviewCanvas colors={avatar || DEFAULT_AVATAR_COLORS} accessories={tryOnAccessories} className="w-full h-64" />
            </Suspense>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-sm font-bold text-amber-500">
              {tryOnItem.price === 0 ? labels.free : `${tryOnItem.price} MC`}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onCloseTryOn} className="mochi-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold">{labels.closePreview}</button>
              {!ownedTryOn && (
                <button type="button" onClick={() => onBuyFromTryOn(tryOnItem)} className="mochi-btn-primary px-4 py-2 rounded-xl text-xs font-bold">
                  {tryOnItem.price === 0 ? labels.getFree : labels.buy}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )}

    {selectedBuyItem && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <div className="w-full max-w-sm bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-6 shadow-2xl space-y-4">
          <h3 className="text-base font-bold text-[color:var(--mochi-text)]">{labels.confirmTitle}</h3>
          <p className="text-xs text-[color:var(--mochi-text-sub)]">
            <span className="font-semibold text-[color:var(--mochi-text)]">{selectedBuyItem.name}</span> —{' '}
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {selectedBuyItem.price === 0 ? labels.free : `${selectedBuyItem.price} MC`}
            </span>
          </p>
          {purchaseError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{purchaseError}</span>
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onCloseBuy} className="mochi-btn-secondary flex-1 py-2.5 rounded-xl text-xs font-semibold">{labels.cancel}</button>
            <button type="button" onClick={onConfirmPurchase} disabled={isPurchasing} className="mochi-btn-primary flex-1 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50">
              {isPurchasing ? labels.purchasing : labels.confirmBtn}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
