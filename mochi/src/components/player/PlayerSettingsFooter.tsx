// Persistent footer action bar for the center Esc Game Menu (Leave, Pause/Resume, Respawn, Resume Game)

import React from 'react';
import { LogOut, Pause, Play, LocateFixed } from 'lucide-react';
import { useI18n } from '../../i18n/context';

export interface PlayerSettingsFooterProps {
  isPaused: boolean;
  onTogglePause?: () => void;
  onClose: () => void;
  onRespawn: () => void;
  onLeaveGame: () => void;
}

export const PlayerSettingsFooter: React.FC<PlayerSettingsFooterProps> = ({
  isPaused,
  onTogglePause,
  onClose,
  onRespawn,
  onLeaveGame
}) => {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 border-t border-[color:var(--player-hud-border)] bg-[color:var(--player-hud-bg)]">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onLeaveGame();
          }}
          className="mochi-hud-btn px-3.5 text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.pages.playerLeaveGame}</span>
        </button>

        {onTogglePause && (
          <button
            type="button"
            onClick={onTogglePause}
            className="mochi-hud-btn mochi-hud-hover px-3.5 text-xs font-semibold mochi-hud-text bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)]"
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            )}
            <span>{isPaused ? t.player.resume : t.player.pause}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onRespawn();
            onClose();
          }}
          className="mochi-hud-btn mochi-hud-hover px-3.5 text-xs font-semibold mochi-hud-text bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)]"
        >
          <LocateFixed className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          <span>{t.pages.playerRespawn}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="mochi-hud-btn mochi-hud-accent-btn px-4 text-xs font-extrabold shadow-lg hover:brightness-110"
      >
        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
        <span>{t.pages.playerBackToGame}</span>
      </button>
    </div>
  );
};
