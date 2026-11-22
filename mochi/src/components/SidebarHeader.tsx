// Sidebar top section: in-game quick action header + elevated user identity & wallet card.

import React from 'react';
import { X, Play, SlidersHorizontal, ArrowLeft, Coins } from 'lucide-react';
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
  const coinBalance = user.coins ?? 100;

  return (
    <div className="space-y-3.5">
      {overlay && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#d9536f] shadow-[0_6px_18px_-6px_rgba(217,83,111,0.8)] flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 text-[#fff6e7]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 4.5c4.2 0 7.5 3 7.5 7S16.2 20 12 20s-7.5-4.5-7.5-8.5 3.3-7 7.5-7Z" />
                  <circle cx="9.3" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
                  <circle cx="14.7" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
                  <path d="M10.4 14.4c.5.6 1 .9 1.6.9s1.1-.3 1.6-.9" />
                </svg>
              </span>
              <div>
                <div className="mochi-wordmark text-base text-white uppercase tracking-wider leading-none">
                  MOCHI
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
                className="mochi-hud-btn px-2.5 text-slate-300 hover:text-white bg-white/5 hover:bg-white/15 border border-white/10"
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
                className="mochi-hud-accent-btn flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[13px] font-extrabold shadow-lg hover:brightness-110 transition-all"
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
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-bold transition-colors"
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
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-[13px] font-bold transition-colors"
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
        className={`w-full flex items-center gap-x-3.5 p-3 rounded-2xl border transition-all text-start group ${
          overlay
            ? 'bg-white/[0.06] hover:bg-white/10 hover:border-white/30 border-white/15'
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
              overlay ? 'border-[#0e131f] bg-[var(--mochi-hud-accent)]' : 'border-[color:var(--mochi-card)] bg-emerald-400'
            }`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`text-sm font-extrabold truncate transition-colors ${
              overlay ? 'text-white group-hover:text-sky-200' : 'text-[color:var(--mochi-text)] group-hover:text-[color:var(--mochi-blue)]'
            }`}
          >
            {user.displayName || user.username}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs font-mono">
            <span className={overlay ? 'text-slate-300' : 'text-[color:var(--mochi-text-muted)]'}>
              #{user.numericId}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/25 font-bold text-[11px] ${
                overlay ? 'text-amber-300' : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              <Coins className="w-3 h-3" aria-hidden="true" />
              <span>{coinBalance.toLocaleString()}</span>
            </span>
            {isAdmin && (
              <span className="px-1.5 py-0.5 rounded bg-[#6f9ef5]/20 text-[#6f9ef5] font-bold text-[10px]">
                ADMIN
              </span>
            )}
          </div>
        </div>
      </button>
    </div>
  );
};
