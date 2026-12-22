// Combined HUD bar, stage overlays, Esc settings modal, and launch overlay stack
// extracted from PlayerViewport to preserve the SRP line ceiling.

import React from 'react';
import type { GameSummary, PlayerPresence } from '../../api/types';
import type { RealtimeRoomClient } from '../../api/rooms';
import type { ReportTargetType } from '../../api/reports';
import type { InputController } from '../../engine/inputController';
import type { AudioBus } from '../../engine/runtime/audioBus';
import type { BackpackRuntime } from '../../engine/runtime/backpackRuntime';
import type { GameState, RuntimeExperienceCapabilities, SessionConsole } from '../../engine/runtime';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { PlayerControlsBar } from './PlayerControlsBar';
import { PlayerStageOverlays } from './PlayerStageOverlays';
import { PlayerSettingsModal } from './PlayerSettingsModal';
import { GameLaunchOverlay, type GameLaunchPhase } from './GameLaunchOverlay';
import type { PlayerPerfSnapshot } from './PlayerPerfStatsBar';
import type { RoomServerMeta } from './useRoomRoster';

export interface PlayerViewportHudProps {
  title: string;
  description: string;
  displayGame: GameSummary | null;
  roomId: string;
  loadPhase: GameLaunchPhase;
  isPaused: boolean;
  isFullscreen: boolean;
  isChatOpen: boolean;
  isSidebarOpen: boolean;
  isSettingsOpen: boolean;
  isTabRosterOpen: boolean;
  settings: GameSettingsValues;
  perfStats: PlayerPerfSnapshot;
  hudState: GameState | null;
  backpack: BackpackRuntime | null;
  consoleSession: SessionConsole;
  activeRoomClient: RealtimeRoomClient | null;
  audioBus: AudioBus | null;
  peers: PlayerPresence[];
  selfId: string | null;
  shard: number | null;
  inviteUrl?: string | null;
  serverMeta?: RoomServerMeta | null;
  mutedPeerIds: Set<string>;
  speakingPeerIds: Set<string>;
  activeInputSummary: string;
  initialReportTarget: { type: ReportTargetType; userId?: string; username?: string } | null;
  pauseLabel: string;
  resumeLabel: string;
  resetLabel: string;
  experienceCapabilities?: RuntimeExperienceCapabilities;
  inputRef: React.MutableRefObject<InputController | null>;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleFullscreen: () => void;
  onToggleChat: () => void;
  onCloseChat: () => void;
  onToggleTabRoster: () => void;
  onCloseTabRoster: () => void;
  onToggleSidebar?: () => void;
  onOpenSettings: () => void;
  onCloseSettings: () => void;
  onLeaveGame?: () => void;
  onToggleMutePeer: (peerId: string) => void;
  onOpenReportPeer: (peer: PlayerPresence) => void;
  onUpdateSettings: (patch: Partial<GameSettingsValues>) => void;
  onSetQualityLevel: (level: number) => void;
  onResetDefaults: () => void;
  isEmoteWheelOpen?: boolean;
  onToggleEmoteWheel?: () => void;
}

export const PlayerViewportHud: React.FC<PlayerViewportHudProps> = ({
  title, description, displayGame, roomId, loadPhase,
  isPaused, isFullscreen, isChatOpen, isSidebarOpen, isSettingsOpen, isTabRosterOpen,
  settings, perfStats, hudState, backpack, consoleSession, activeRoomClient, audioBus,
  peers, selfId, shard, inviteUrl, serverMeta, mutedPeerIds, speakingPeerIds, activeInputSummary,
  initialReportTarget, pauseLabel, resumeLabel, resetLabel, experienceCapabilities, inputRef,
  onTogglePause, onRestart, onToggleFullscreen, onToggleChat, onCloseChat,
  onToggleTabRoster, onCloseTabRoster, onToggleSidebar, onOpenSettings, onCloseSettings,
  onLeaveGame, onToggleMutePeer, onOpenReportPeer, onUpdateSettings, onSetQualityLevel, onResetDefaults,
  isEmoteWheelOpen, onToggleEmoteWheel
}) => {
  const allowShiftLock = experienceCapabilities?.allowShiftLock ?? true;
  const classicChatEnabled = experienceCapabilities?.classicChatEnabled ?? true;
  const voiceChatEnabled = experienceCapabilities?.voiceChatEnabled ?? true;
  return (
  <>
    <PlayerControlsBar
      variant="floating" title={title} description={description}
      isPaused={isPaused} isFullscreen={isFullscreen} isChatOpen={isChatOpen}
      isMenuOpen={isSidebarOpen} isSettingsOpen={isSettingsOpen} isTabRosterOpen={isTabRosterOpen}
      isTouchPadVisible={settings.showTouchPad} micMuted={settings.micMuted} cameraLockMode={settings.cameraLockMode}
      playerCount={selfId ? peers.length : undefined}
      gameId={displayGame?.id} roomId={roomId} shard={shard} inviteUrl={inviteUrl} serverMeta={serverMeta}
      isEmoteWheelOpen={isEmoteWheelOpen} onToggleEmoteWheel={onToggleEmoteWheel}
      allowShiftLock={allowShiftLock} classicChatEnabled={classicChatEnabled} voiceChatEnabled={voiceChatEnabled}
      onToggleMicMute={() => onUpdateSettings({ micMuted: !settings.micMuted })}
      onToggleShiftLock={() => onUpdateSettings({ cameraLockMode: settings.cameraLockMode === 'shift_lock' ? 'free' : 'shift_lock' })}
      pauseLabel={pauseLabel} resumeLabel={resumeLabel} resetLabel={resetLabel}
      onTogglePause={onTogglePause} onRestart={onRestart} onToggleFullscreen={onToggleFullscreen}
      onToggleChat={onToggleChat} onToggleTabRoster={onToggleTabRoster}
      onToggleMenu={onToggleSidebar} onOpenSettings={onOpenSettings} onLeaveGame={onLeaveGame}
      onToggleTouchPad={() => onUpdateSettings({ showTouchPad: !settings.showTouchPad })}
    />
    <PlayerStageOverlays
      roomId={roomId} showTouchPad={settings.showTouchPad} showPerfStats={settings.showPerfStats}
      showControlHints={settings.showControlHints} showDevConsole={settings.showDevConsole}
      perfStats={perfStats} hudState={hudState} backpack={backpack} cameraLockMode={settings.cameraLockMode}
      allowShiftLock={allowShiftLock} classicChatEnabled={classicChatEnabled}
      consoleSession={consoleSession} roomClient={activeRoomClient} peers={peers} selfId={selfId}
      creatorId={displayGame?.creatorId} creatorName={displayGame?.creatorName}
      mutedPeerIds={mutedPeerIds} speakingPeerIds={speakingPeerIds} isChatOpen={isChatOpen}
      isTabRosterOpen={isTabRosterOpen} activeInputSummary={activeInputSummary}
      onCloseChat={onCloseChat} onCloseTabRoster={onCloseTabRoster}
      onToggleMutePeer={onToggleMutePeer} onReportPeer={onOpenReportPeer}
      onVirtualMove={(vec) => inputRef.current?.setVirtualJoystick(vec.x, vec.y)}
      onVirtualAction={(action, active) => {
        if (action === 'jump' && active) inputRef.current?.queueTouchJump();
        inputRef.current?.setVirtualAction(action, active);
      }}
    />
    <PlayerSettingsModal
      isOpen={isSettingsOpen} gameTitle={title} gameId={displayGame?.id} roomId={roomId}
      creatorId={displayGame?.creatorId} creatorName={displayGame?.creatorName}
      initialReportTarget={initialReportTarget} settings={settings} isFullscreen={isFullscreen}
      isPaused={isPaused} peers={peers} selfId={selfId} shard={shard} inviteUrl={inviteUrl ?? undefined}
      mutedPeerIds={mutedPeerIds} audioBus={audioBus}
      allowShiftLock={allowShiftLock} voiceChatEnabled={voiceChatEnabled}
      onToggleMutePeer={onToggleMutePeer}
      onTogglePause={onTogglePause} onClose={onCloseSettings} onUpdateSettings={onUpdateSettings}
      onSetQualityLevel={onSetQualityLevel} onResetDefaults={onResetDefaults}
      onToggleFullscreen={onToggleFullscreen} onRestartScene={onRestart}
      onLeaveGame={onLeaveGame ?? (() => {})}
    />
    <GameLaunchOverlay
      game={displayGame} phase={loadPhase} isMenuOpen={isSidebarOpen}
      onToggleMenu={onToggleSidebar} onLeaveGame={onLeaveGame}
    />
  </>
  );
};
