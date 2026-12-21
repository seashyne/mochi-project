// Full-screen in-app game launch overlay shown seamlessly while a 3D world loads.
// Keeps the left menu trigger and leave control available without triggering a page reload.

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Menu, Sparkles } from 'lucide-react';
import { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { inferWorldCategory, resolveGameThumbnail, GameCoverEmpty } from '../home/gameThumbHelpers';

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
  const thumbnail = game ? resolveGameThumbnail(game) : null;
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
      className={`absolute inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[color:var(--mochi-bg)] transition-studio-transform duration-base ${
        isFadingOut ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Full-bleed blurred cover art backdrop, only when the creator supplied one */}
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 select-none pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_28%,color-mix(in_oklab,var(--mochi-blue)_16%,transparent),color-mix(in_oklab,var(--mochi-bg)_88%,transparent)_62%,var(--mochi-bg)_100%)]"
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
              className="mochi-hud-pill mochi-hud-btn mochi-hud-hover px-2.5 text-xs font-bold mochi-hud-text"
            >
              <span className="w-6 h-6 rounded-lg bg-[color:var(--mochi-blue)] flex items-center justify-center shrink-0">
                <Menu className="w-3.5 h-3.5 text-[color:var(--player-on-accent)]" aria-hidden="true" />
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
            className="mochi-hud-pill mochi-hud-btn mochi-hud-hover px-3 text-xs font-semibold mochi-hud-text hover:border-[color:var(--player-hud-border)]"
          >
            <ArrowLeft className="w-3.5 h-3.5 mochi-hud-text-sub" aria-hidden="true" />
            <span>{t.pages.playerLeaveGame}</span>
          </button>
        )}
      </div>

      {/* Centered launch hero card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="mochi-dialog-surface mochi-modal-pop w-full max-w-xl rounded-3xl p-5 sm:p-7 space-y-5">
          {/* 16:9 World Cover Preview */}
          <div className="mochi-launch-cover relative rounded-2xl border border-[color:var(--player-dialog-border)] bg-[color:var(--mochi-bg)] shadow-inner">
            {thumbnail ? (
              <img src={thumbnail} alt={title} className="mochi-launch-cover-motion w-full h-full object-cover" />
            ) : (
              <GameCoverEmpty title={title} />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[color:var(--mochi-bg)]/85 via-transparent to-transparent" />
            <div className="mochi-hud-pill absolute top-3 start-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider mochi-hud-accent-text">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>{category}</span>
            </div>
            <div className="mochi-hud-pill absolute bottom-3 start-3 inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide mochi-hud-text">
              <span className="mochi-live-dot text-[color:var(--mochi-blue)] bg-[color:var(--mochi-blue)]" aria-hidden="true" />
              <span>TONNAM BETA 3D</span>
            </div>
          </div>

          {/* World Title & Description */}
          <div className="text-center space-y-1.5 px-1">
            <h1 className="mochi-launch-title font-extrabold tracking-tight mochi-hud-text">
              {title}
            </h1>
            <p className="mochi-launch-desc text-xs sm:text-sm mochi-hud-text-sub line-clamp-2">
              {description}
            </p>
          </div>

          {/* Animated Progress Bar & Phase Readout */}
          <div className="space-y-2.5">
            <div className="relative h-2 rounded-full bg-[color:var(--player-hover)] overflow-hidden">
              <div
                style={{ transform: `scaleX(${progress / 100})` }}
                className="mochi-hud-accent-btn relative h-full w-full origin-left rounded-full transition-studio-transform duration-slow overflow-hidden"
              >
                <div className="mochi-launch-beam absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[color:var(--player-on-accent)]/50 to-transparent" />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 mochi-hud-text font-medium">
                <Loader2 className="w-3.5 h-3.5 mochi-hud-accent-text animate-spin" aria-hidden="true" />
                <span>{statusText}</span>
              </span>
              <span className="font-mono text-[11px] font-bold mochi-hud-accent-text tabular-nums">
                {`${progress}%`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom safe-area quick controls hint */}
      <div className="mochi-player-bottombar relative z-10 flex items-center justify-center">
        <div className="mochi-hud-pill inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full text-[10px] font-mono mochi-hud-text-sub">
          {KEYBIND_PILLS.map((key) => (
            <span
              key={key}
              className="px-1.5 py-0.5 rounded bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] mochi-hud-accent-text font-bold"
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
