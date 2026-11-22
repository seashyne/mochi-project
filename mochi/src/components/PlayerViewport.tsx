// Interactive 3D WebGL2 Full-Screen Game Player Viewport with Floating Glass HUD, Center Settings Modal, and Launch Overlay
// Connects RuntimeEngine, Procedural Humanoid Avatar, FollowCamera, SceneLoader, AudioBus, and TouchJoystick

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RuntimeEngine } from '../engine/runtimeEngine';
import { InputController } from '../engine/inputController';
import { MultiplayerManager } from '../engine/multiplayerManager';
import { CharacterPhysicsController } from '../engine/physics';
import { bindPlayerAvatar } from '../engine/avatar/playerAvatar';
import { FollowCamera } from '../engine/camera/followCamera';
// 3D WebGL2 gameplay viewport connecting RuntimeEngine, world loading, and Esc/HUD controls
import { GameRuntime, GameState, SessionConsole } from '../engine/runtime';
import { STARTER_ENVIRONMENT } from '../engine/environment/environmentTypes';
import { applySpawnPoint, createPlayerSession } from '../engine/runtime/playerSession';
import { useI18n } from '../i18n/context';
import { GameSummary } from '../api/types';
import { gamesApi } from '../api/games';
import { RealtimeRoomClient, readShardParam } from '../api/rooms';
import { useAuthStore } from '../store/useAuthStore';
import { PlayerControlsBar } from './player/PlayerControlsBar';
import { PlayerStageOverlays } from './player/PlayerStageOverlays';
import { GameLaunchOverlay, GameLaunchPhase } from './player/GameLaunchOverlay';
import { PlayerSettingsModal } from './player/PlayerSettingsModal';
import { useRoomRoster } from './player/useRoomRoster';
import { mountPlayableWorldSession, MountedWorldHandle, usePlayerGameplayHotkeys } from './player/playWorldLoader';
import type { ReportTargetType } from '../api/reports';
import { PlayerPerfSnapshot } from './player/PlayerPerfStatsBar';
import { applyGameSettingsToSession } from './player/applyGameSettings';
import { usePlayerSettingsSync } from './player/usePlayerSettingsSync';
import {
  summarizeInput, toggleFullscreen, handleTogglePause, handleRespawnPlayer,
  observeViewportResize, stepPlayerFrame, createPlayerRigidBody, buildPerfSnapshot, INITIAL_PERF_SNAPSHOT
} from './player/viewportHelpers';

export interface PlayerViewportProps {
  activeGame: GameSummary | null;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onLeaveGame?: () => void;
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
  onCloseSettings
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RuntimeEngine | null>(null);
  const followCameraRef = useRef<FollowCamera | null>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);
  const inputRef = useRef<InputController | null>(null);
  const respawnRef = useRef<(() => void) | null>(null);
  const spawnPointRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const localPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));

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
  const consoleSession = useMemo(() => new SessionConsole(), []);

  const isSettingsOpen = controlledSettingsOpen ?? localSettingsOpen;
  const openSettings = onOpenSettings ?? (() => setLocalSettingsOpen(true));
  const closeSettings = onCloseSettings ?? (() => setLocalSettingsOpen(false));

  const { settings, updateSettings, setQualityLevel, resetDefaults, invertCameraYRef, profileRef } =
    usePlayerSettingsSync({
      engineRef, followCameraRef, runtimeRef, canvasRef, isSidebarOpen, isSettingsOpen, onOpenSettings: openSettings
    });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const roster = useRoomRoster(activeRoomClient);
  const respawnToastRef = useRef(t.pages.respawnSuccessToast);
  respawnToastRef.current = t.pages.respawnSuccessToast;
  usePlayerGameplayHotkeys({
    isSettingsOpen, isChatOpen,
    onToggleTabRoster: () => setIsTabRosterOpen((prev) => !prev),
    onOpenChat: () => setIsChatOpen(true)
  });

  const displayGame = resolvedGame ?? activeGame;
  const roomId = activeGame ? `room_${activeGame.slug}` : 'room_lobby_default';

  useEffect(() => {
    setResolvedGame(activeGame);
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLoadPhase('loading');
    setIsPaused(false);

    const engine = new RuntimeEngine();
    const input = new InputController();
    const multiplayer = new MultiplayerManager();
    const playerId = user?.id || `player_${Math.random().toString(36).substring(2, 7)}`;
    const roomClient = new RealtimeRoomClient(roomId, token || undefined, playerId, undefined, true, activeGame?.id, readShardParam());

    const playerBody = createPlayerRigidBody(playerId);
    engine.getPhysicsWorld().addBody(playerBody);
    const controller = new CharacterPhysicsController(playerBody, engine.getPhysicsWorld());
    const followCamera = new FollowCamera({ target: playerBody.position });
    engine.setFollowCamera(followCamera);

    engineRef.current = engine;
    followCameraRef.current = followCamera;
    inputRef.current = input;
    setActiveRoomClient(roomClient);

    engine.init(canvas, { showcase: false });
    input.attach(canvas);

    const scene = engine.getScene();
    const { avatar, dispose: disposeAvatar } = bindPlayerAvatar();
    let worldHandle: MountedWorldHandle | null = null;
    let pausedVelocity: { x: number; y: number; z: number } | null = null;
    playerBody.type = 'kinematic';
    let cancelled = false;
    let readyTimer: number | null = null;
    const fallbackTimer = window.setTimeout(() => { if (!cancelled) setLoadPhase('ready'); }, 6500);
    let runtime: GameRuntime | null = null;
    let unsubscribeBeforePhysics = () => {};

    if (scene) {
      consoleSession.clear();
      const session = createPlayerSession({
        scene, consoleSession, physics: engine.getPhysicsWorld(), multiplayer, controller, body: playerBody,
        playerId, playerName: user?.displayName || user?.username || 'Player', environmentState: STARTER_ENVIRONMENT
      });
      runtime = session.runtime;
      runtimeRef.current = runtime;
      setHudState(runtime.state);
      unsubscribeBeforePhysics = engine.onBeforePhysics((dt) => { runtime?.prePhysics(); worldHandle?.tick(dt); });
      scene.add(avatar.root);
      setLoadPhase('connecting');

      const applySpawn = (point: { x: number; y: number; z: number } | null) => {
        if (cancelled) return;
        if (point) spawnPointRef.current = point;
        applySpawnPoint(controller, followCamera, point, multiplayer);
      };
      respawnRef.current = () => {
        handleRespawnPlayer({
          engine, runtime, player: session.player, multiplayer, controller, followCamera, avatarRoot: avatar.root,
          localPos: localPosRef.current, fallbackSpawn: spawnPointRef.current,
          notifyMessage: respawnToastRef.current, setIsPaused
        });
      };

      worldHandle = mountPlayableWorldSession({
        activeGame, scene, engine, runtime, canvas, followCamera, physics: engine.getPhysicsWorld(),
        onGameResolved: setResolvedGame,
        onSpawn: applySpawn,
        onApplySettings: () => {
          profileRef.current = applyGameSettingsToSession(settingsRef.current, { engine, followCamera, runtime, canvas });
        },
        onReady: () => {
          if (cancelled) return;
          setLoadPhase('spawning');
          readyTimer = window.setTimeout(() => { if (!cancelled) setLoadPhase('ready'); }, 260);
        }
      });

      multiplayer.attach(scene, roomClient);
      engine.setMultiplayerManager(multiplayer);
    } else {
      setLoadPhase('ready');
    }

    profileRef.current = applyGameSettingsToSession(settingsRef.current, { engine, followCamera, runtime, canvas });
    roomClient
      .connect()
      .then(() => {
        if (!cancelled && worldHandle) multiplayer.notifyRespawn(controller.getPosition(), controller.getFacingAngle());
      })
      .catch(() => {});
    engine.start();
    if (activeGame?.id) gamesApi.recordPlay(activeGame.id).catch(() => {});

    let lastHudUpdate = 0;
    const HUD_INTERVAL_MS = 250;

    const unsubscribeFps = engine.onFpsUpdate((currentFps, currentFrameMs) => {
      const state = input.poll();
      const dt = Math.max(0.001, Math.min(0.1, currentFrameMs / 1000));
      pausedVelocity = stepPlayerFrame({
        state, dt, worldReady: worldHandle?.isReady() ?? true,
        worldUpdate: (pos) => worldHandle?.update(pos) ?? true,
        playerBody, controller, followCamera, avatar,
        localPos: localPosRef.current, multiplayer, runtime, pausedVelocity,
        invertCameraY: invertCameraYRef.current, cameraLockMode: settingsRef.current.cameraLockMode
      });

      const now = performance.now();
      if (now - lastHudUpdate >= HUD_INTERVAL_MS) {
        lastHudUpdate = now;
        worldHandle?.syncRuntime(runtime);
        setActiveInputSummary(summarizeInput(state, controller.getGrounded(), t.player));
        setPerfStats(buildPerfSnapshot(engine, currentFps, currentFrameMs, profileRef.current));
      }
    });

    const stopResize = observeViewportResize(stageContainerRef.current, canvas, engine);
    const handleFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      stopResize();
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      unsubscribeFps(); unsubscribeBeforePhysics(); input.detach(); multiplayer.detach();
      runtime?.dispose(); runtimeRef.current = null; followCameraRef.current = null; respawnRef.current = null;
      setHudState(null); roomClient.disconnect(); worldHandle?.dispose();
      if (scene) scene.remove(avatar.root);
      disposeAvatar(); engine.destroy(); setActiveRoomClient(null);
    };
  }, [activeGame, roomId, t.player, token, user?.id]);

  const handleToggleFullscreen = () => void toggleFullscreen(stageContainerRef.current);
  const triggerRespawn = () => respawnRef.current?.();
  const title = displayGame ? displayGame.title : t.player.defaultTitle;
  const shellScale = settings.hudScale === 'compact' ? 'mochi-hud-scale-compact' : settings.hudScale === 'large' ? 'mochi-hud-scale-large' : '';
  const shellClass = `mochi-player-shell ${shellScale} ${settings.reduceMotion ? 'mochi-reduce-motion' : ''}`.trim();

  return (
    <section className={shellClass}>
      <div ref={stageContainerRef} className="relative w-full h-full overflow-hidden bg-[#090b10]">
        <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
        <PlayerControlsBar
          variant="floating" title={title} description={displayGame?.description || t.player.defaultDesc}
          isPaused={isPaused} isFullscreen={isFullscreen} isChatOpen={isChatOpen}
          isMenuOpen={isSidebarOpen} isSettingsOpen={isSettingsOpen} isTabRosterOpen={isTabRosterOpen}
          isTouchPadVisible={settings.showTouchPad} playerCount={roster.peers.length}
          pauseLabel={t.player.pause} resumeLabel={t.player.resume} resetLabel={t.pages.playerRespawn}
          onTogglePause={() => handleTogglePause(engineRef.current, isPaused, setIsPaused)}
          onRestart={triggerRespawn} onToggleFullscreen={handleToggleFullscreen}
          onToggleChat={() => setIsChatOpen((prev) => !prev)}
          onToggleTabRoster={() => setIsTabRosterOpen((prev) => !prev)}
          onToggleMenu={onToggleSidebar} onOpenSettings={openSettings} onLeaveGame={onLeaveGame}
          onToggleTouchPad={() => updateSettings({ showTouchPad: !settings.showTouchPad })}
        />
        <PlayerStageOverlays
          roomId={roomId} showTouchPad={settings.showTouchPad} showPerfStats={settings.showPerfStats}
          showControlHints={settings.showControlHints} showDevConsole={settings.showDevConsole}
          perfStats={perfStats} hudState={hudState} consoleSession={consoleSession}
          roomClient={activeRoomClient} peers={roster.peers} selfId={roster.selfId}
          creatorId={displayGame?.creatorId} creatorName={displayGame?.creatorName}
          mutedPeerIds={roster.mutedPeerIds} isChatOpen={isChatOpen} isTabRosterOpen={isTabRosterOpen}
          activeInputSummary={activeInputSummary}
          onCloseChat={() => setIsChatOpen(false)} onCloseTabRoster={() => setIsTabRosterOpen(false)}
          onToggleMutePeer={roster.toggleMutePeer}
          onReportPeer={(peer) => { setInitialReportTarget({ type: 'player', userId: peer.id, username: peer.username }); openSettings(); }}
          onVirtualMove={(vec) => inputRef.current?.setVirtualJoystick(vec.x, vec.y)}
          onVirtualAction={(action, active) => inputRef.current?.setVirtualAction(action, active)}
        />
        <PlayerSettingsModal
          isOpen={isSettingsOpen} gameTitle={title} gameId={displayGame?.id} roomId={roomId}
          creatorId={displayGame?.creatorId} creatorName={displayGame?.creatorName}
          initialReportTarget={initialReportTarget}
          settings={settings} isFullscreen={isFullscreen} isPaused={isPaused}
          peers={roster.peers} selfId={roster.selfId} shard={roster.shard} inviteUrl={roster.inviteUrl}
          mutedPeerIds={roster.mutedPeerIds} audioBus={runtimeRef.current?.audio ?? null}
          onToggleMutePeer={roster.toggleMutePeer}
          onTogglePause={() => handleTogglePause(engineRef.current, isPaused, setIsPaused)}
          onClose={() => { setInitialReportTarget(null); closeSettings(); }}
          onUpdateSettings={updateSettings} onSetQualityLevel={setQualityLevel}
          onResetDefaults={resetDefaults} onToggleFullscreen={handleToggleFullscreen}
          onRestartScene={triggerRespawn} onLeaveGame={onLeaveGame ?? (() => {})}
        />
        <GameLaunchOverlay game={displayGame} phase={loadPhase} isMenuOpen={isSidebarOpen} onToggleMenu={onToggleSidebar} onLeaveGame={onLeaveGame} />
      </div>
    </section>
  );
};

export default PlayerViewport;
