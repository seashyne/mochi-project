// Compact glass purchase prompt shown in PlayerViewport when Lua calls PromptPurchase.

import React from 'react';
import { Coins, Sparkles, X } from 'lucide-react';
import type { GameProduct } from '../../api/platformM30';
import { useI18n } from '../../i18n/context';
import { EmoteWheelOverlay, type EmoteOption } from './EmoteWheelOverlay';
import { useAvatarStore } from '../../store/useAvatarStore';

export { EmoteWheelOverlay };

export const PlayerStageModals: React.FC<
  PlayerPurchaseModalProps & {
    isEmoteWheelOpen: boolean;
    activeEmoteId: string | null;
    customEmotes?: EmoteOption[];
    onTriggerEmote: (id: string) => void;
    onCloseEmoteWheel: () => void;
  }
> = ({ isEmoteWheelOpen, activeEmoteId, customEmotes, onTriggerEmote, onCloseEmoteWheel, ...buyProps }) => {
  const equippedEmotes = useAvatarStore((s) => s.avatar?.emoteIds);
  return (
    <>
      <PlayerPurchaseModal {...buyProps} />
      <EmoteWheelOverlay
        isOpen={isEmoteWheelOpen}
        equippedEmotes={equippedEmotes}
        customEmotes={customEmotes}
        activeEmoteId={activeEmoteId}
        onTriggerEmote={onTriggerEmote}
        onClose={onCloseEmoteWheel}
      />
    </>
  );
};

export interface PlayerPurchaseModalProps {
  product: GameProduct | null;
  buying: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const PlayerPurchaseModal: React.FC<PlayerPurchaseModalProps> = ({
  product,
  buying,
  error,
  onConfirm,
  onCancel
}) => {
  const { t } = useI18n();
  if (!product) return null;

  return (
    <div className="mochi-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="mochi-dialog-surface w-full max-w-sm rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-base mochi-hud-text">{t.pages.shopConfirmTitle}</h3>
          </div>
          <button type="button" onClick={onCancel} className="mochi-hud-text-sub hover:text-[color:var(--player-hud-text)] p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <p className="font-bold text-sm mochi-hud-text">{product.name}</p>
            <span className="px-2 py-0.5 rounded-full bg-[color:var(--player-hover)] text-[10px] font-bold uppercase mochi-hud-text-sub">
              {product.productType === 'gamepass' ? 'GamePass' : 'DevProduct'}
            </span>
          </div>
          {product.description && <p className="text-xs mochi-hud-text-sub">{product.description}</p>}
          <p className="font-mono text-sm font-bold text-amber-300 pt-1">{product.priceCoins} MC</p>
          {error && <p className="text-xs font-semibold text-rose-400 pt-1">{error}</p>}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="mochi-hud-hover px-3.5 py-2 rounded-xl bg-[color:var(--player-hover)] text-xs font-bold mochi-hud-text">
            {t.pages.gameDetailsBackCatalog}
          </button>
          <button
            type="button"
            disabled={buying}
            onClick={onConfirm}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{buying ? t.pages.shopPurchasing : t.pages.shopConfirmBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
