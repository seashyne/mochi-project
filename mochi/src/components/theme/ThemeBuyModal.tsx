// Native modal <dialog> for confirming a Theme Store purchase with real Mochi Coins balance check.

import React, { useEffect, useId, useRef } from 'react';
import { AlertCircle, Coins, Palette, X } from 'lucide-react';
import { ThemePreset } from '../../theme/themeCatalog';
import { useI18n } from '../../i18n/context';
import { attachDialogLightDismiss } from '../../lib/dialogDismiss';

export interface ThemeBuyModalProps {
  preset: ThemePreset | null;
  price: number;
  balance: number;
  isPurchasing: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const ThemeBuyModal: React.FC<ThemeBuyModalProps> = ({
  preset,
  price,
  balance,
  isPurchasing,
  error,
  onClose,
  onConfirm
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (preset && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!preset && dialog.open) {
      dialog.close();
    }
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    const detachDismiss = attachDialogLightDismiss(dialog);
    return () => {
      dialog.removeEventListener('close', handleClose);
      detachDismiss();
    };
  }, [preset, onClose]);

  const remaining = balance - price;
  const canAfford = remaining >= 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="mochi-game-dialog !max-w-md"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {preset && (
        <>
          <div className="px-5 pt-5 pb-3.5 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                style={{ backgroundColor: preset.palette.accent }}
                className="mochi-theme-swatch w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
              >
                <Palette className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2 id={titleId} className="text-base font-extrabold text-white truncate">
                {p.themeConfirmBuyTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={p.close}
              className="mochi-hud-btn px-2 text-slate-300 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white truncate">{preset.name}</div>
                <div className="text-xs text-slate-300">{preset.tagline}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {[preset.palette.bg, preset.palette.card, preset.palette.accent].map((hex, i) => (
                  <span
                    key={i}
                    style={{ backgroundColor: hex }}
                    className="mochi-theme-swatch w-4 h-4 rounded-full border border-white/25"
                  />
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{p.themeConfirmBuyBody}</p>

            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">{p.themeBuy}</span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-300">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{price === 0 ? p.themeFree : `${price} MC`}</span>
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-2">
                <span className="text-slate-300">{p.themeBalanceAfter}</span>
                <span
                  className={`font-mono font-extrabold ${
                    canAfford ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {canAfford ? `${remaining.toLocaleString()} MC` : p.themeInsufficientCoins}
                </span>
              </div>
            </div>

            {(error || !canAfford) && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error || p.themeInsufficientCoins}</span>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="mochi-hud-btn flex-1 px-4 text-xs font-semibold text-slate-100 bg-white/10 hover:bg-white/15 border border-white/15"
              >
                {p.cancel}
              </button>
              <button
                type="button"
                disabled={isPurchasing || !canAfford}
                onClick={onConfirm}
                className="mochi-btn-primary mochi-hud-btn flex-1 px-4 text-xs font-extrabold disabled:opacity-45"
              >
                {isPurchasing ? '...' : `${p.themeBuy} · ${price} MC`}
              </button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
};

export default ThemeBuyModal;
