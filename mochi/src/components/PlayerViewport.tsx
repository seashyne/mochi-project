// Interactive 3D WebGL2 Full-Screen Game Player Viewport with Floating Glass HUD, Center Settings Modal, and Launch Overlay
// Connects RuntimeEngine, Procedural Humanoid Avatar, FollowCamera, SceneLoader, AudioBus, and TouchJoystick

import React, { useMemo, useRef, useState } from 'react';
import { RuntimeEngine } from '../engine/runtimeEngine';
import { InputController } from '../engine/inputController';
import { CharacterPhysicsController } from '../engine/physics';
import { FollowCamera } from '../engine/camera/followCamera';
import { GameRuntime, GameState, resolveExperienceCapabilities, SessionConsole, type RuntimeExperienceCapabilities } from '../engine/runtime';
import { useI18n } from '../i18n/context';
import { GameSummary } from '../api/types';
import { RealtimeRoomClient } from '../api/rooms';
import { useAuthStore } from '../store/useAuthStore';
import { PlayerViewportHud } from './player/PlayerViewportHud';
import { PlayerStageModals } from './player/PlayerPurchaseModal';
import type { GameLaunchPhase } from './player/GameLaunchOverlay';
import { useRoomRoster } from './player/useRoomRoster';
import { usePlayerGameplayHotkeys } from './player/playWorldLoader';
import { usePlayerM28Controls } from './player/usePlayerM28Controls';
import { usePlayerM30Platform } from './player/usePlayerM30Platform';
import type { ReportTargetType } from '../api/reports';
import { PlayerPerfSnapshot } from './player/PlayerPerfStatsBar';
import { usePlayerSettingsSync } from './player/usePlayerSettingsSync';
import { usePlayerViewportSession } from './player/usePlayerViewportSession';
import { toggleFullscreen, handleTogglePause, INITIAL_PERF_SNAPSHOT } from './player/viewportHelpers';

export interface PlayerViewportProps {
  activeGame: GameSummary | null;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onLeaveGame?: () => void;
  onTeleportGame?: (target: { targetGameId: string; shard?: number; accessCode?: string }) => void;
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  onCloseSettings?: () => void;
}

export const PlayerViewport: React.FC<PlayerViewportProps> = ({
  activeGame,
  isSidebarOpen = false,
  onToggleSidebar,
  onLeaveGame,
  isSettingsOpen: controlledSettingsOpen,
  onOpenSettings,
  onCloseSettings,
  onTeleportGame
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RuntimeEngine | null>(null);
  const followCameraRef = useRef<FollowCamera | null>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);
  const controllerRef = useRef<CharacterPhysicsController | null>(null);
  const inputRef = useRef<InputController | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isTabRosterOpen, setIsTabRosterOpen] = useState(false);
  const [localSettingsOpen, setLocalSettingsOpen] = useState(false);
  const [resolvedGame, setResolvedGame] = useState<GameSummary | null>(activeGame);
  const [initialReportTarget, setInitialReportTarget] = useState<{ type: ReportTargetType; userId?: string; username?: string } | null>(null);
  const [loadPhase, setLoadPhase] = useState<GameLaunchPhase>('loading');
  const [activeInputSummary, setActiveInputSummary] = useState(t.player.readyInput);
  const [activeRoomClient, setActiveRoomClient] = useState<RealtimeRoomClient | null>(null);
  const [hudState, setHudState] = useState<GameState | null>(null);
  const [perfStats, setPerfStats] = useState<PlayerPerfSnapshot>(INITIAL_PERF_SNAPSHOT);
  const [expCaps, setExpCaps] = useState<RuntimeExperienceCapabilities>(() => resolveExperienceCapabilities(null));
  const expCapsRef = useRef(expCaps);
  expCapsRef.current = expCaps;
  const consoleSession = useMemo(() => new SessionConsole(), []);

  const isSettingsOpen = controlledSettingsOpen ?? localSettingsOpen;
  const openSettings = onOpenSettings ?? (() => setLocalSettingsOpen(true));
  const closeSettings = onCloseSettings ?? (() => setLocalSettingsOpen(false));

  const { settings, updateSettings, setQualityLevel, resetDefaults, invertCameraYRef, profileRef } = usePlayerSettingsSync({
    engineRef, followCameraRef, runtimeRef, canvasRef, isSidebarOpen, isSettingsOpen, onOpenSettings: openSettings
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const roster = useRoomRoster(activeRoomClient);
  const m30 = usePlayerM30Platform({ gameId: activeGame?.id, token, runtimeRef, roomClient: activeRoomClient, onTeleport: onTeleportGame });
  const { voiceRef } = usePlayerM28Controls({
    canvasRef, runtimeRef, controllerRef, followCameraRef, activeRoomClient,
    selfId: roster.selfId, peers: roster.peers, mutedPeerIds: roster.mutedPeerIds,
    settings, isModalOpen: isSettingsOpen || isChatOpen, allowShiftLock: expCaps.allowShiftLock,
    voiceChatEnabled: expCaps.voiceChatEnabled, onUpdateSettings: updateSettings, onToggleEmoteWheel: m30.toggleEmoteWheel
  });
  usePlayerGameplayHotkeys({
    isSettingsOpen, isChatOpen, canOpenChat: expCaps.classicChatEnabled,
    onToggleTabRoster: () => setIsTabRosterOpen((prev) => !prev),
    onOpenChat: () => setIsChatOpen(true)
  });

  const displayGame = resolvedGame ?? activeGame;
  const roomId = activeGame ? `room_${activeGame.slug}` : 'room_lobby_default';

  const { triggerRespawn } = usePlayerViewportSession({
    activeGame,
    roomId,
    token: token ?? undefined,
    userId: user?.id ?? undefined,
    playerName: user?.displayName || user?.username || 'Player',
    inputLabels: t.player,
    respawnToastLabel: t.pages.respawnSuccessToast,
    consoleSession,
    refs: {
      stageContainer: stageContainerRef,
      canvas: canvasRef,
      engine: engineRef,
      followCamera: followCameraRef,
      runtime: runtimeRef,
      controller: controllerRef,
      input: inputRef,
      capabilities: expCapsRef,
      settings: settingsRef,
      profile: profileRef,
      invertCameraY: invertCameraYRef,
      voice: voiceRef,
      emote: m30.emoteRef
    },
    handlers: {
      onResolvedGame: setResolvedGame,
      onLoadPhase: setLoadPhase,
      onPausedChange: setIsPaused,
      onRoomClient: setActiveRoomClient,
      onHudState: setHudState,
      onInputSummary: setActiveInputSummary,
      onPerfStats: setPerfStats,
      onCapabilities: setExpCaps,
      onFullscreenChange: setIsFullscreen,
      onChatClosed: () => setIsChatOpen(false)
    }
  });

  const handleToggleFullscreen = () => void toggleFullscreen(stageContainerRef.current);
  const title = displayGame ? displayGame.title : t.player.defaultTitle;
  const shellScale = settings.hudScale === 'compact' ? 'mochi-hud-scale-compact' : settings.hudScale === 'large' ? 'mochi-hud-scale-large' : '';
  const shellClass = `mochi-player-shell ${shellScale} ${settings.reduceMotion ? 'mochi-reduce-motion' : ''}`.trim();

  return (
    <section className={shellClass}>
      <div ref={stageContainerRef} className="relative w-full h-full overflow-hidden bg-tone-bg">
        <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
        <PlayerViewportHud
          title={title} description={displayGame?.description || t.player.defaultDesc}
          displayGame={displayGame} roomId={roomId} loadPhase={loadPhase}
          isPaused={isPaused} isFullscreen={isFullscreen} isChatOpen={isChatOpen}
          isSidebarOpen={isSidebarOpen} isSettingsOpen={isSettingsOpen} isTabRosterOpen={isTabRosterOpen}
          settings={settings} perfStats={perfStats} hudState={hudState}
          backpack={runtimeRef.current?.backpack ?? null} consoleSession={consoleSession}
          activeRoomClient={activeRoomClient} audioBus={runtimeRef.current?.audio ?? null}
          peers={roster.peers} selfId={roster.selfId} shard={roster.shard} inviteUrl={roster.inviteUrl} serverMeta={roster.serverMeta}
          mutedPeerIds={roster.mutedPeerIds} speakingPeerIds={roster.speakingPeerIds}
          activeInputSummary={activeInputSummary} initialReportTarget={initialReportTarget}
          pauseLabel={t.player.pause} resumeLabel={t.player.resume} resetLabel={t.pages.playerRespawn}
          experienceCapabilities={expCaps} inputRef={inputRef}
          onTogglePause={() => handleTogglePause(engineRef.current, isPaused, setIsPaused)}
          onRestart={triggerRespawn} onToggleFullscreen={handleToggleFullscreen}
          onToggleChat={() => setIsChatOpen((prev) => !prev)} onCloseChat={() => setIsChatOpen(false)}
          onToggleTabRoster={() => setIsTabRosterOpen((prev) => !prev)} onCloseTabRoster={() => setIsTabRosterOpen(false)}
          onToggleSidebar={onToggleSidebar} onOpenSettings={openSettings}
          onCloseSettings={() => { setInitialReportTarget(null); closeSettings(); }} onLeaveGame={onLeaveGame}
          onToggleMutePeer={roster.toggleMutePeer}
          onOpenReportPeer={(peer) => { setInitialReportTarget({ type: 'player', userId: peer.id, username: peer.username }); openSettings(); }}
          onUpdateSettings={updateSettings} onSetQualityLevel={setQualityLevel} onResetDefaults={resetDefaults}
          isEmoteWheelOpen={m30.isEmoteWheelOpen} onToggleEmoteWheel={m30.toggleEmoteWheel}
        />
        <PlayerStageModals
          product={m30.promptProduct} buying={m30.buying} error={m30.purchaseError} onConfirm={() => void m30.confirmPurchase()} onCancel={m30.cancelPurchase}
          isEmoteWheelOpen={m30.isEmoteWheelOpen} activeEmoteId={m30.activeEmoteId}
          customEmotes={m30.emoteCatalog.map(({ id, label }) => ({ id, label }))}
          onTriggerEmote={m30.triggerEmote} onCloseEmoteWheel={m30.closeEmoteWheel}
        />
      </div>
    </section>
  );
};

export default PlayerViewport;
