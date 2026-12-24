// Tonnam Beta floating in-game HUD overlay:
// Game-launcher glass capsules with real SVG icons, keycap hints, live pulse, and GPU motion.

import React, { useState } from 'react';
import {
  Crosshair,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MessageSquare,
  SlidersHorizontal,
  Smile,
  UserPlus,
  Users
} from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { CameraLockMode } from '../../store/useGameSettingsStore';
import { BrandIcon } from '../common/CoinIcon';
import { InGamePartyInvitePopover } from './InGamePartyInvitePopover';
import type { RoomServerMeta } from './useRoomRoster';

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
  gameId?: string;
  roomId?: string;
  shard?: number | null;
  inviteUrl?: string | null;
  serverMeta?: RoomServerMeta | null;
  isEmoteWheelOpen?: boolean;
  onToggleEmoteWheel?: () => void;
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
  voiceChatEnabled = true,
  gameId,
  roomId,
  shard = null,
  inviteUrl = null,
  serverMeta = null,
  isEmoteWheelOpen = false,
  onToggleEmoteWheel
}) => {
  const { t } = useI18n();
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  return (
    <div className="mochi-player-topbar mochi-hud-enter-top absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 pointer-events-none">
      {/* Top-Left: Menu + Esc Settings + Chat (/) + Voice + Shift-Lock */}
      <div className="mochi-hud-pill inline-flex items-center gap-1.5 p-1.5 rounded-2xl pointer-events-auto">
        {onToggleMenu && (
          <button
            type="button"
            onClick={onToggleMenu}
            aria-expanded={isMenuOpen}
            aria-label={t.pages.playerMenu}
            className={`mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-bold mochi-hud-text ${
              isMenuOpen ? 'mochi-hud-active-pill' : ''
            }`}
          >
            <BrandIcon className="w-6 h-6 rounded-lg shadow-sm" />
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
            className={`mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-bold mochi-hud-text ${
              isSettingsOpen ? 'mochi-hud-active-pill mochi-hud-accent-text' : ''
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 mochi-hud-accent-text shrink-0" aria-hidden="true" />
            <kbd className="hidden xl:inline-block px-1 py-0.5 rounded bg-[color:var(--player-hover)] text-[9px] font-mono mochi-hud-text-sub">
              ESC
            </kbd>
          </button>
        )}

        {classicChatEnabled && (
          <button
            type="button"
            onClick={onToggleChat}
            aria-pressed={isChatOpen}
            aria-label={t.pages.messagesTitle}
            title={`${t.pages.messagesTitle} (/)`}
            className={`mochi-hud-btn mochi-pressable px-2.5 text-xs font-bold ${
              isChatOpen
                ? 'mochi-hud-accent-btn shadow-md'
                : 'mochi-hud-text mochi-hud-hover'
            }`}
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span className="mochi-hud-label-wide">{t.pages.messagesTitle}</span>
            <kbd className={`hidden xl:inline-block px-1 py-0.5 rounded text-[9px] font-mono ${isChatOpen ? 'bg-black/15' : 'bg-[color:var(--player-hover)] mochi-hud-text-sub'}`}>
              /
            </kbd>
          </button>
        )}

        {voiceChatEnabled && onToggleMicMute && (
          <button
            type="button"
            onClick={onToggleMicMute}
            aria-pressed={!micMuted}
            aria-label={micMuted ? t.pages.voiceMicMuted : t.pages.voiceMicOn}
            title={micMuted ? t.pages.voiceMicMuted : t.pages.voiceMicOn}
            className={`mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-bold ${
              !micMuted
                ? 'mochi-hud-accent-text'
                : 'mochi-hud-text mochi-hud-text-sub'
            }`}
          >
            {micMuted ? (
              <MicOff className="w-4 h-4 text-rose-400" aria-hidden="true" />
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="mochi-live-dot text-emerald-400 bg-emerald-400" aria-hidden="true" />
                <Mic className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              </span>
            )}
          </button>
        )}

        {allowShiftLock && onToggleShiftLock && (
          <button
            type="button"
            onClick={onToggleShiftLock}
            aria-pressed={cameraLockMode === 'shift_lock'}
            aria-label={t.pages.cameraShiftLock}
            title={`${t.pages.cameraShiftLock} (Alt)`}
            className={`mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-bold ${
              cameraLockMode === 'shift_lock'
                ? 'mochi-hud-active-pill mochi-hud-accent-text'
                : 'mochi-hud-text mochi-hud-text-sub'
            }`}
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {onToggleEmoteWheel && (
          <button
            type="button"
            data-testid="hud-emote-btn"
            onClick={onToggleEmoteWheel}
            aria-pressed={isEmoteWheelOpen}
            aria-label={`${t.clothing.emotesTitle} (B)`}
            title={`${t.clothing.emotesTitle} (B)`}
            className={`mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-bold ${
              isEmoteWheelOpen
                ? 'mochi-hud-active-pill mochi-hud-accent-text'
                : 'mochi-hud-text mochi-hud-text-sub'
            }`}
          >
            <Smile className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Top-Right: 1-Click Party Invite + Live Players Roster (Tab) + Fullscreen */}
      <div className="mochi-hud-pill inline-flex items-center gap-1.5 p-1.5 rounded-2xl pointer-events-auto shrink-0">
        {(gameId || shard !== null || inviteUrl) && (
          <button
            type="button"
            data-testid="hud-invite-party-btn"
            aria-expanded={isInviteOpen}
            onClick={() => setIsInviteOpen((prev) => !prev)}
            aria-label={t.pages.hudInviteTitle}
            title={t.pages.hudInviteTitle}
            className={`mochi-hud-btn mochi-pressable px-2.5 text-xs font-bold ${
              isInviteOpen
                ? 'mochi-hud-accent-btn shadow-md'
                : 'mochi-hud-text mochi-hud-hover'
            }`}
          >
            <UserPlus className={`w-4 h-4 ${isInviteOpen ? 'text-current' : 'mochi-hud-accent-text'}`} aria-hidden="true" />
            <span className="mochi-hud-label-wide">{t.pages.hudInvite}</span>
            {typeof shard === 'number' && (
              <span className={`hidden sm:inline font-mono text-[10px] ${isInviteOpen ? 'opacity-85' : 'mochi-hud-text-sub'}`}>#{shard}</span>
            )}
          </button>
        )}
        {onToggleTabRoster && (
          <button
            type="button"
            onClick={onToggleTabRoster}
            aria-pressed={isTabRosterOpen}
            aria-label={t.pages.playersInWorldCount}
            title={`${t.pages.playersInWorldCount} (Tab)`}
            className={`mochi-hud-btn mochi-pressable px-3 text-xs font-bold ${
              isTabRosterOpen
                ? 'mochi-hud-accent-btn shadow-md'
                : 'mochi-hud-text mochi-hud-hover'
            }`}
          >
            <span className={`mochi-live-dot ${isTabRosterOpen ? 'text-current bg-current' : 'text-emerald-400 bg-emerald-400'}`} aria-hidden="true" />
            <Users className="w-4 h-4" aria-hidden="true" />
            {typeof playerCount === 'number' && (
              <span className="font-mono text-xs tabular-nums">{playerCount}</span>
            )}
            <kbd className={`hidden xl:inline-block px-1 py-0.5 rounded text-[9px] font-mono ${isTabRosterOpen ? 'bg-black/15' : 'bg-[color:var(--player-hover)] mochi-hud-text-sub'}`}>
              TAB
            </kbd>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? t.pages.displayWindowed : t.pages.displayFullscreen}
          className="mochi-hud-btn mochi-pressable mochi-hud-hover px-2.5 text-xs font-semibold mochi-hud-text"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
          )}
        </button>
      </div>

      <InGamePartyInvitePopover
        key={`${gameId}/${roomId}/${shard}`}
        open={isInviteOpen}
        gameId={gameId}
        roomId={roomId}
        shard={shard}
        inviteUrl={inviteUrl}
        playerCount={playerCount}
        serverMeta={serverMeta}
        onClose={() => setIsInviteOpen(false)}
      />
    </div>
  );
};
