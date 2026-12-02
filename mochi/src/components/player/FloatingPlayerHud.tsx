// Mochi decluttered floating in-game HUD overlay:
// Top-left: Menu + Esc Settings + Chat (press /)
// Top-right: Tab Player List trigger (press Tab) + Fullscreen

import React from 'react';
import {
  Crosshair,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MessageSquare,
  SlidersHorizontal,
  Users
} from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { CameraLockMode } from '../../store/useGameSettingsStore';

export interface FloatingPlayerHudProps {
  title: string;
  description: string;
  isPaused: boolean;
  isFullscreen: boolean;
  isChatOpen: boolean;
  isMenuOpen: boolean;
  isSettingsOpen: boolean;
  isTabRosterOpen?: boolean;
  isTouchPadVisible: boolean;
  micMuted?: boolean;
  cameraLockMode?: CameraLockMode;
  playerCount?: number;
  pauseLabel: string;
  resumeLabel: string;
  resetLabel: string;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleFullscreen: () => void;
  onToggleChat: () => void;
  onToggleTabRoster?: () => void;
  onToggleMenu?: () => void;
  onOpenSettings?: () => void;
  onLeaveGame?: () => void;
  onToggleTouchPad?: () => void;
  onToggleMicMute?: () => void;
  onToggleShiftLock?: () => void;
  allowShiftLock?: boolean;
  classicChatEnabled?: boolean;
  voiceChatEnabled?: boolean;
}

export const FloatingPlayerHud: React.FC<FloatingPlayerHudProps> = ({
  isFullscreen,
  isChatOpen,
  isMenuOpen,
  isSettingsOpen,
  isTabRosterOpen = false,
  micMuted = true,
  cameraLockMode = 'free',
  playerCount,
  onToggleFullscreen,
  onToggleChat,
  onToggleTabRoster,
  onToggleMenu,
  onOpenSettings,
  onToggleMicMute,
  onToggleShiftLock,
  allowShiftLock = true,
  classicChatEnabled = true,
  voiceChatEnabled = true
}) => {
  const { t } = useI18n();

  return (
    <div className="mochi-player-topbar absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 pointer-events-none">
      {/* Top-Left: Menu + Esc Settings + Chat (/) */}
      <div className="mochi-hud-pill inline-flex items-center gap-1 p-1 rounded-2xl pointer-events-auto">
        {onToggleMenu && (
          <button
            type="button"
            onClick={onToggleMenu}
            aria-expanded={isMenuOpen}
            aria-label={t.pages.playerMenu}
            className={`mochi-hud-btn px-2 text-xs font-bold text-white hover:bg-white/10 ${
              isMenuOpen ? 'mochi-hud-active-pill' : ''
            }`}
          >
            <img src="/favicon.svg" alt="" className="w-5 h-5 rounded-md object-cover shrink-0" />
            <span className="mochi-hud-label-wide pe-0.5">{t.pages.playerMenu}</span>
          </button>
        )}

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-expanded={isSettingsOpen}
            aria-label={t.pages.gameOpenSettings}
            title={`${t.pages.gameOpenSettings} (Esc)`}
            className={`mochi-hud-btn px-2.5 text-xs font-bold text-white hover:bg-white/10 ${
              isSettingsOpen ? 'mochi-hud-active-pill mochi-hud-accent-text' : ''
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 mochi-hud-accent-text shrink-0" aria-hidden="true" />
          </button>
        )}

        {classicChatEnabled && (
          <button
            type="button"
            onClick={onToggleChat}
            aria-pressed={isChatOpen}
            aria-label={t.pages.messagesTitle}
            title={`${t.pages.messagesTitle} (/)`}
            className={`mochi-hud-btn px-2.5 text-xs font-bold ${
              isChatOpen
                ? 'mochi-hud-accent-btn shadow-md'
                : 'text-slate-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="mochi-hud-label-wide">{t.pages.messagesTitle}</span>
          </button>
        )}

        {voiceChatEnabled && onToggleMicMute && (
          <button
            type="button"
            onClick={onToggleMicMute}
            aria-pressed={!micMuted}
            aria-label={micMuted ? t.pages.voiceMicMuted : t.pages.voiceMicOn}
            title={micMuted ? t.pages.voiceMicMuted : t.pages.voiceMicOn}
            className={`mochi-hud-btn px-2 text-xs font-bold ${
              !micMuted
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            {micMuted ? <MicOff className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" /> : <Mic className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />}
          </button>
        )}

        {allowShiftLock && onToggleShiftLock && (
          <button
            type="button"
            onClick={onToggleShiftLock}
            aria-pressed={cameraLockMode === 'shift_lock'}
            aria-label={t.pages.cameraShiftLock}
            title={`${t.pages.cameraShiftLock} (Alt)`}
            className={`mochi-hud-btn px-2 text-xs font-bold ${
              cameraLockMode === 'shift_lock'
                ? 'mochi-hud-active-pill mochi-hud-accent-text'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Top-Right: Tab Players Roster + Fullscreen */}
      <div className="mochi-hud-pill inline-flex items-center gap-1 p-1 rounded-2xl pointer-events-auto shrink-0">
        {onToggleTabRoster && (
          <button
            type="button"
            onClick={onToggleTabRoster}
            aria-pressed={isTabRosterOpen}
            aria-label={t.pages.playersInWorldCount}
            title={`${t.pages.playersInWorldCount} (Tab)`}
            className={`mochi-hud-btn px-2.5 text-xs font-bold ${
              isTabRosterOpen
                ? 'mochi-hud-accent-btn shadow-md'
                : 'text-slate-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            {typeof playerCount === 'number' && (
              <span className="font-mono text-[11px] tabular-nums">{playerCount}</span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? t.pages.displayWindowed : t.pages.displayFullscreen}
          className="mochi-hud-btn px-2 text-xs font-semibold text-slate-200 hover:text-white hover:bg-white/10"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
};
