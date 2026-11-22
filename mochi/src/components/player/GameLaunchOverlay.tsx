// Full-screen in-app game launch overlay shown seamlessly while a 3D world loads.
// Keeps the left menu trigger and leave control available without triggering a page reload.

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Menu, Sparkles } from 'lucide-react';
import { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { inferWorldCategory, resolveGameThumbnail } from '../home/gameThumbHelpers';

export type GameLaunchPhase = 'loading' | 'connecting' | 'spawning' | 'ready';

export interface GameLaunchOverlayProps {
  game: GameSummary | null;
  phase: GameLaunchPhase;
  isMenuOpen?: boolean;
  onToggleMenu?: () => void;
  onLeaveGame?: () => void;
}

const PROGRESS_BY_PHASE: Record<GameLaunchPhase, number> = {
  loading: 34,
  connecting: 68,
  spawning: 90,
  ready: 100
};

const KEYBIND_PILLS = ['WASD', 'SPACE', 'SHIFT', 'DRAG'];

export const GameLaunchOverlay: React.FC<GameLaunchOverlayProps> = ({
  game,
  phase,
  isMenuOpen = false,
  onToggleMenu,
  onLeaveGame
}) => {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(phase !== 'ready');

  useEffect(() => {
    if (phase !== 'ready') {
      setMounted(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setMounted(false), 380);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (!mounted) return null;

  const title = game?.title || t.player.defaultTitle;
  const description = game?.description || t.player.defaultDesc;
  const thumbnail = game ? resolveGameThumbnail(game) : '/thumbnails/parkour-sky-course.png';
  const category = game ? game.genre || inferWorldCategory(game) : '3D';
  const progress = PROGRESS_BY_PHASE[phase];
  const isFadingOut = phase === 'ready';

  const statusText =
    phase === 'connecting'
      ? t.pages.playerConnectingRoom
      : phase === 'spawning' || phase === 'ready'
        ? t.pages.playerSpawningAvatar
        : t.pages.playerLoadingWorld;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={statusText}
      className={`absolute inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#090b10] transition-all duration-300 ease-out ${
        isFadingOut ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Full-bleed blurred 3D cover art backdrop */}
      <img
        src={thumbnail}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 select-none pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(56,189,248,0.16),rgba(9,11,16,0.88)_62%,#090b10_100%)] pointer-events-none"
      />

      {/* Top safe-area bar: left menu trigger + leave button */}
      <div className="mochi-player-topbar relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {onToggleMenu && (
            <button
              type="button"
              onClick={onToggleMenu}
              aria-label={t.nav.toggleSidebar}
              aria-expanded={isMenuOpen}
              className="mochi-hud-pill mochi-hud-btn px-2.5 text-xs font-bold text-white hover:bg-white/10"
            >
              <span className="w-6 h-6 rounded-lg bg-[#d9536f] flex items-center justify-center shrink-0">
                <Menu className="w-3.5 h-3.5 text-[#fff6e7]" aria-hidden="true" />
              </span>
              <span className="mochi-hud-label-wide pe-0.5">{t.pages.playerMenu}</span>
            </button>
          )}
        </div>

        {onLeaveGame && (
          <button
            type="button"
            onClick={onLeaveGame}
            aria-label={t.pages.playerLeaveGame}
            className="mochi-hud-pill mochi-hud-btn px-3 text-xs font-semibold text-slate-200 hover:text-white hover:border-white/25"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
            <span>{t.pages.playerLeaveGame}</span>
          </button>
        )}
      </div>

      {/* Centered launch hero card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-xl rounded-3xl bg-[#0e121c]/90 backdrop-blur-2xl border border-white/15 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)] p-5 sm:p-7 space-y-5">
          {/* 16:9 World Cover Preview */}
          <div className="mochi-launch-cover relative rounded-2xl border border-white/15 bg-[#090b10] shadow-inner">
            <img
              src={thumbnail}
              alt={title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090b10]/85 via-transparent to-transparent" />
            <div className="absolute top-3 start-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090b10]/80 backdrop-blur-md border border-white/15 text-[10px] font-mono font-bold uppercase tracking-wider text-sky-300">
              <Sparkles className="w-3 h-3 text-[#38bdf8]" aria-hidden="true" />
              <span>{category}</span>
            </div>
            <div className="absolute bottom-3 start-3 inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#090b10]/75 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-white">
              <span className="w-2 h-2 rounded-full bg-[#38bdf8] animate-pulse" aria-hidden="true" />
              <span>MOCHI 3D</span>
            </div>
          </div>

          {/* World Title & Description */}
          <div className="text-center space-y-1.5 px-1">
            <h1 className="mochi-launch-title font-extrabold tracking-tight text-white">
              {title}
            </h1>
            <p className="mochi-launch-desc text-xs sm:text-sm text-slate-400 line-clamp-2">
              {description}
            </p>
          </div>

          {/* Animated Progress Bar & Phase Readout */}
          <div className="space-y-2.5">
            <div className="relative h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                style={{ width: `${progress}%` }}
                className="mochi-hud-accent-btn relative h-full rounded-full transition-[width] duration-500 ease-out overflow-hidden"
              >
                <div className="mochi-launch-beam absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-slate-300 font-medium">
                <Loader2 className="w-3.5 h-3.5 mochi-hud-accent-text animate-spin" aria-hidden="true" />
                <span>{statusText}</span>
              </span>
              <span className="font-mono text-[11px] font-bold mochi-hud-accent-text tabular-nums">
                {progress}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom safe-area quick controls hint */}
      <div className="mochi-player-bottombar relative z-10 flex items-center justify-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0e121c]/70 border border-white/[0.08] text-[10px] font-mono text-slate-400">
          {KEYBIND_PILLS.map((key) => (
            <span
              key={key}
              className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-sky-300 font-bold"
            >
              {key}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default GameLaunchOverlay;
