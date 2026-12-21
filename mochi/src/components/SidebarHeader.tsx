// Sidebar top section: in-game quick action header + elevated user identity & wallet card.

import React from 'react';
import { X, Play, SlidersHorizontal, ArrowLeft } from 'lucide-react';
import { BrandIcon, CoinIcon } from './common/CoinIcon';
import { UserProfile } from '../api/types';
import { useI18n } from '../i18n/context';

export interface SidebarHeaderProps {
  user: UserProfile;
  isAdmin: boolean;
  overlay: boolean;
  onOpenProfile: () => void;
  onClose?: () => void;
  onOpenGameSettings?: () => void;
  onLeaveGame?: () => void;
}

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  user,
  isAdmin,
  overlay,
  onOpenProfile,
  onClose,
  onOpenGameSettings,
  onLeaveGame
}) => {
  const { t } = useI18n();
  const coinBalance = user.coins ?? 0;

  return (
    <div className="space-y-3.5">
      {overlay && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-3">
              <BrandIcon className="w-9 h-9 rounded-xl shadow-brand-glow" />
              <div>
                <div className="mochi-wordmark text-sm mochi-hud-text uppercase tracking-wider leading-none">
                  TONNAM BETA
                </div>
                <div className="text-[11px] font-semibold mochi-hud-accent-text mt-1">
                  {t.pages.friendInGame}
                </div>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                autoFocus
                onClick={onClose}
                aria-label={t.pages.close}
                className="mochi-hud-btn px-2.5 mochi-hud-text-sub mochi-hud-hover border border-[color:var(--player-hud-border)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* In-Game Quick Action Strip */}
          <div className="grid grid-cols-2 gap-2.5">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="mochi-hud-accent-btn flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[13px] font-extrabold shadow-lg hover:brightness-110 transition-mochi-ui"
              >
                <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span className="truncate">{t.pages.playerBackToGame}</span>
              </button>
            )}
            {onOpenGameSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenGameSettings();
                }}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] mochi-hud-hover-strong border border-[color:var(--player-hud-border)] mochi-hud-text text-[13px] font-bold transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4 mochi-hud-accent-text shrink-0" aria-hidden="true" />
                <span className="truncate">{t.pages.gameTabGraphics}</span>
              </button>
            )}
          </div>

          {onLeaveGame && (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onLeaveGame();
              }}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-800 dark:text-rose-200 text-[13px] font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{t.pages.playerLeaveGame}</span>
            </button>
          )}
        </div>
      )}

      {/* Elevated User Identity & Wallet Card */}
      <button
        type="button"
        onClick={onOpenProfile}
        className={`w-full flex items-center gap-x-3.5 p-3 rounded-2xl border transition-mochi-ui text-start group ${
          overlay
            ? 'bg-[color:var(--player-hover)] mochi-hud-hover-strong border-[color:var(--player-hud-border)]'
            : 'bg-[var(--mochi-card)] hover:border-[color:var(--mochi-blue)] border-[color:var(--mochi-border)] shadow-sm'
        }`}
      >
        <div className="relative shrink-0">
          <div className="mochi-btn-primary w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-base border border-white/25 shadow-sm">
            {user.displayName?.[0]?.toUpperCase() || user.username[0]?.toUpperCase()}
          </div>
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full border-2 ${
              overlay ? 'border-tone-bg bg-[var(--mochi-hud-accent)]' : 'border-[color:var(--mochi-card)] bg-emerald-400'
            }`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`text-sm font-extrabold truncate transition-colors ${
              overlay ? 'mochi-hud-text group-hover:mochi-hud-accent-text' : 'text-[color:var(--mochi-text)] group-hover:text-[color:var(--mochi-blue)]'
            }`}
          >
            {user.displayName || user.username}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs font-mono">
            <span className={overlay ? 'mochi-hud-text-sub' : 'text-[color:var(--mochi-text-muted)]'}>
              #{user.numericId}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/25 font-bold text-[11px] ${
                overlay ? 'mochi-hud-text' : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              <CoinIcon className="w-3.5 h-3.5" />
              <span>{coinBalance.toLocaleString()}</span>
            </span>
            {isAdmin && (
              <span className="px-1.5 py-0.5 rounded bg-tone-accent/20 text-tone-accent font-bold text-[10px]">
                ADMIN
              </span>
            )}
          </div>
        </div>
      </button>
    </div>
  );
};
