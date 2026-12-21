// Glassmorphic 3D Player Command Bar & Floating Full-Screen HUD router
// Provides Pause/Resume, Reset Scene, Room Chat Drawer toggle, Fullscreen toggle, and input keybind chips

import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  MessageSquare,
  Keyboard
} from 'lucide-react';
import { FloatingPlayerHud } from './FloatingPlayerHud';
import type { RoomServerMeta } from './useRoomRoster';
import type { CameraLockMode } from '../../store/useGameSettingsStore';

export interface PlayerControlsBarProps {
  title: string;
  description: string;
  isPaused: boolean;
  isFullscreen: boolean;
  isChatOpen: boolean;
  pauseLabel: string;
  resumeLabel: string;
  resetLabel: string;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleFullscreen: () => void;
  onToggleChat: () => void;
  variant?: 'bar' | 'floating';
  isMenuOpen?: boolean;
  isSettingsOpen?: boolean;
  isTouchPadVisible?: boolean;
  onToggleMenu?: () => void;
  onOpenSettings?: () => void;
  onLeaveGame?: () => void;
  onToggleTouchPad?: () => void;
  onToggleTabRoster?: () => void;
  isTabRosterOpen?: boolean;
  micMuted?: boolean;
  cameraLockMode?: CameraLockMode;
  onToggleMicMute?: () => void;
  onToggleShiftLock?: () => void;
  playerCount?: number;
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

const KEYBIND_HINTS: { keyLabel: string; action: string }[] = [
  { keyLabel: 'WASD', action: 'Move' },
  { keyLabel: 'SPACE', action: 'Jump' },
  { keyLabel: 'SHIFT', action: 'Sprint' },
  { keyLabel: 'DRAG', action: 'Orbit' }
];

export const PlayerControlsBar: React.FC<PlayerControlsBarProps> = ({
  title,
  description,
  isPaused,
  isFullscreen,
  isChatOpen,
  pauseLabel,
  resumeLabel,
  resetLabel,
  onTogglePause,
  onRestart,
  onToggleFullscreen,
  onToggleChat,
  variant = 'bar',
  isMenuOpen = false,
  isSettingsOpen = false,
  isTouchPadVisible = false,
  onToggleMenu,
  onOpenSettings,
  onLeaveGame,
  onToggleTouchPad,
  onToggleTabRoster,
  isTabRosterOpen = false,
  micMuted,
  cameraLockMode,
  onToggleMicMute,
  onToggleShiftLock,
  playerCount,
  allowShiftLock = true,
  classicChatEnabled = true,
  voiceChatEnabled = true,
  gameId,
  roomId,
  shard,
  inviteUrl,
  serverMeta,
  isEmoteWheelOpen,
  onToggleEmoteWheel
}) => {
  if (variant === 'floating') {
    return (
      <FloatingPlayerHud
        title={title}
        description={description}
        isPaused={isPaused}
        isFullscreen={isFullscreen}
        isChatOpen={isChatOpen}
        isMenuOpen={isMenuOpen}
        isSettingsOpen={isSettingsOpen}
        isTabRosterOpen={isTabRosterOpen}
        isTouchPadVisible={isTouchPadVisible}
        micMuted={micMuted}
        cameraLockMode={cameraLockMode}
        onToggleMicMute={onToggleMicMute}
        onToggleShiftLock={onToggleShiftLock}
        onToggleTabRoster={onToggleTabRoster}
        playerCount={playerCount}
        allowShiftLock={allowShiftLock}
        classicChatEnabled={classicChatEnabled}
        voiceChatEnabled={voiceChatEnabled}
        gameId={gameId}
        roomId={roomId}
        shard={shard}
        inviteUrl={inviteUrl}
        serverMeta={serverMeta}
        isEmoteWheelOpen={isEmoteWheelOpen}
        onToggleEmoteWheel={onToggleEmoteWheel}
        pauseLabel={pauseLabel}
        resumeLabel={resumeLabel}
        resetLabel={resetLabel}
        onTogglePause={onTogglePause}
        onRestart={onRestart}
        onToggleFullscreen={onToggleFullscreen}
        onToggleChat={onToggleChat}
        onToggleMenu={onToggleMenu}
        onOpenSettings={onOpenSettings}
        onLeaveGame={onLeaveGame}
        onToggleTouchPad={onToggleTouchPad}
      />
    );
  }

  return (
    <div className="mochi-glass-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Active World Title */}
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[color:var(--mochi-text)] truncate">{title}</h2>
          </div>
          <p className="text-xs text-[color:var(--mochi-text-muted)] truncate">{description}</p>
        </div>

        {/* Viewport Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5 text-emerald-400 fill-current" aria-hidden="true" />
            ) : (
              <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            )}
            <span>{isPaused ? resumeLabel : pauseLabel}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            <span>{resetLabel}</span>
          </button>

          {classicChatEnabled && (
            <button
              type="button"
              onClick={onToggleChat}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-mochi-ui duration-fast ease-mochi-out ${
                isChatOpen ? 'mochi-btn-primary' : 'mochi-btn-secondary'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Room Chat</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Windowed' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* Compact Keybind HUD Strip */}
      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[color:var(--mochi-border)]">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[color:var(--mochi-text-muted)] me-1">
          <Keyboard className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          <span>CONTROLS</span>
        </span>
        {KEYBIND_HINTS.map((item) => (
          <div
            key={item.keyLabel}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[color:var(--mochi-card)] border border-[color:var(--mochi-border)] text-[10px] font-mono"
          >
            <span className="font-bold text-[color:var(--player-accent)]">{item.keyLabel}</span>
            <span className="text-[color:var(--mochi-text-sub)]">{item.action}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PlayerControlsBar;
