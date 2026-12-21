// Mounts and tears down the live player session: RuntimeEngine, InputController,
// MultiplayerManager, character physics, follow camera, avatar binding, the
// playable world session, and the per-frame HUD/perf sampling.
// Kept out of PlayerViewport so the component stays within the SRP line ceiling.

import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RuntimeEngine } from '../../engine/runtimeEngine';
import { InputController } from '../../engine/inputController';
import { MultiplayerManager } from '../../engine/multiplayerManager';
import { CharacterPhysicsController } from '../../engine/physics';
import { bindPlayerAvatar } from '../../engine/avatar/playerAvatar';
import { FollowCamera } from '../../engine/camera/followCamera';
import {
  FallRespawnTracker,
  GameRuntime,
  SessionConsole,
  type GameState,
  type RuntimeExperienceCapabilities
} from '../../engine/runtime';
import { STARTER_ENVIRONMENT } from '../../engine/environment/environmentTypes';
import { applySpawnPoint, createPlayerSession } from '../../engine/runtime/playerSession';
import { VoiceChatClient } from '../../engine/runtime/voiceChatClient';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { gamesApi } from '../../api/games';
import { createSessionTelemetryTracker } from '../../api/telemetry';
import { RealtimeRoomClient, readAccessCodeParam, readShardParam } from '../../api/rooms';
import type { GameSummary } from '../../api/types';
import type { GameLaunchPhase } from './GameLaunchOverlay';
import type { PlayerPerfSnapshot } from './PlayerPerfStatsBar';
import type { ActiveEmoteRuntime } from './playerFrameStep';
import { applyGameSettingsToSession, type ComputedRenderProfile } from './applyGameSettings';
import { mountPlayableWorldSession, type MountedWorldHandle } from './playWorldLoader';
import {
  applyWorldExperienceSettings,
  buildPerfSnapshot,
  createPlayerRigidBody,
  handleRespawnPlayer,
  observeViewportResize,
  stepPlayerFrame,
  summarizeInput,
  type InputLabels
} from './viewportHelpers';

const HUD_INTERVAL_MS = 250;
const LOAD_FALLBACK_MS = 6500;
const READY_TRANSITION_MS = 260;

export interface PlayerViewportSessionRefs {
  stageContainer: MutableRefObject<HTMLDivElement | null>;
  canvas: MutableRefObject<HTMLCanvasElement | null>;
  engine: MutableRefObject<RuntimeEngine | null>;
  followCamera: MutableRefObject<FollowCamera | null>;
  runtime: MutableRefObject<GameRuntime | null>;
  controller: MutableRefObject<CharacterPhysicsController | null>;
  input: MutableRefObject<InputController | null>;
  capabilities: MutableRefObject<RuntimeExperienceCapabilities>;
  settings: MutableRefObject<GameSettingsValues>;
  profile: MutableRefObject<ComputedRenderProfile>;
  invertCameraY: MutableRefObject<boolean>;
  voice: MutableRefObject<VoiceChatClient | null>;
  emote?: MutableRefObject<ActiveEmoteRuntime | null>;
}

export interface PlayerViewportSessionHandlers {
  onResolvedGame: (game: GameSummary | null) => void;
  onLoadPhase: (phase: GameLaunchPhase) => void;
  onPausedChange: (paused: boolean) => void;
  onRoomClient: (client: RealtimeRoomClient | null) => void;
  onHudState: (state: GameState | null) => void;
  onInputSummary: (summary: string) => void;
  onPerfStats: (stats: PlayerPerfSnapshot) => void;
  onCapabilities: (caps: RuntimeExperienceCapabilities) => void;
  onFullscreenChange: (fullscreen: boolean) => void;
  onChatClosed: () => void;
}

export interface PlayerViewportSessionOptions {
  activeGame: GameSummary | null;
  roomId: string;
  token?: string;
  userId?: string;
  playerName: string;
  inputLabels: InputLabels;
  respawnToastLabel: string;
  consoleSession: SessionConsole;
  refs: PlayerViewportSessionRefs;
  handlers: PlayerViewportSessionHandlers;
}

export function usePlayerViewportSession(options: PlayerViewportSessionOptions): { triggerRespawn: () => void } {
  const {
    activeGame, roomId, token, userId, playerName, inputLabels, respawnToastLabel, consoleSession
  } = options;

  const {
    stageContainer, canvas, engine: engineRef, followCamera: followCameraRef, runtime: runtimeRef,
    controller: controllerRef, input: inputRef, capabilities: expCapsRef, settings: settingsRef,
    profile: profileRef, invertCameraY: invertCameraYRef, voice: voiceRef, emote: emoteRef
  } = options.refs;

  const {
    onResolvedGame, onLoadPhase, onPausedChange, onRoomClient, onHudState, onInputSummary,
    onPerfStats, onCapabilities, onFullscreenChange, onChatClosed
  } = options.handlers;

  const respawnRef = useRef<(() => void) | null>(null);
  const spawnPointRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const localPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const fallRespawnRef = useRef(new FallRespawnTracker(null));
  const respawnToastRef = useRef(respawnToastLabel);
  respawnToastRef.current = respawnToastLabel;

  useEffect(() => {
    onResolvedGame(activeGame);
    const canvasEl = canvas.current;
    if (!canvasEl) return;
    onLoadPhase('loading');
    onPausedChange(false);

    const engine = new RuntimeEngine();
    const input = new InputController();
    const multiplayer = new MultiplayerManager();
    const playerId = userId || `player_${Math.random().toString(36).substring(2, 7)}`;
    multiplayer.setLocalPlayerId(playerId);
    const roomClient = new RealtimeRoomClient(
      roomId,
      token || undefined,
      playerId,
      undefined,
      true,
      activeGame?.id,
      readShardParam(),
      readAccessCodeParam(),
      undefined,
      playerName
    );

    const playerBody = createPlayerRigidBody(playerId);
    engine.getPhysicsWorld().addBody(playerBody);
    const controller = new CharacterPhysicsController(playerBody, engine.getPhysicsWorld());
    const followCamera = new FollowCamera({ target: playerBody.position });
    engine.setFollowCamera(followCamera);

    engineRef.current = engine;
    followCameraRef.current = followCamera;
    controllerRef.current = controller;
    inputRef.current = input;
    onRoomClient(roomClient);

    engine.init(canvasEl, { showcase: false });
    input.attach(canvasEl);

    const scene = engine.getScene();
    const { avatar, dispose: disposeAvatar } = bindPlayerAvatar();
    let worldHandle: MountedWorldHandle | null = null;
    let pausedVelocity: { x: number; y: number; z: number } | null = null;
    playerBody.type = 'kinematic';
    let cancelled = false;
    let readyTimer: number | null = null;
    const fallbackTimer = window.setTimeout(() => { if (!cancelled) onLoadPhase('ready'); }, LOAD_FALLBACK_MS);
    let runtime: GameRuntime | null = null;
    let unsubscribeBeforePhysics = () => {};
    let unsubscribeBeforeRender = () => {};
    const prevPlayerPos = { x: playerBody.position.x, y: playerBody.position.y, z: playerBody.position.z };
    const interpPlayerPos = { x: playerBody.position.x, y: playerBody.position.y, z: playerBody.position.z };

    if (scene) {
      consoleSession.clear();
      const session = createPlayerSession({
        scene, consoleSession, physics: engine.getPhysicsWorld(), multiplayer, controller, body: playerBody, avatar,
        playerId, playerName, environmentState: STARTER_ENVIRONMENT
      });
      runtime = session.runtime;
      runtimeRef.current = runtime;
      onHudState(runtime.state);
      unsubscribeBeforePhysics = engine.onBeforePhysics((dt) => {
        prevPlayerPos.x = playerBody.position.x;
        prevPlayerPos.y = playerBody.position.y;
        prevPlayerPos.z = playerBody.position.z;
        runtime?.prePhysics();
        worldHandle?.tick(dt);
      });
      scene.add(avatar.root);
      onLoadPhase('connecting');

      const applySpawn = (point: { x: number; y: number; z: number } | null) => {
        if (cancelled) return;
        if (point) spawnPointRef.current = point;
        applySpawnPoint(controller, followCamera, point, multiplayer);
      };
      respawnRef.current = () => {
        fallRespawnRef.current.reset();
        handleRespawnPlayer({
          engine, runtime, player: session.player, multiplayer, controller, followCamera, avatarRoot: avatar.root,
          localPos: localPosRef.current, fallbackSpawn: spawnPointRef.current,
          notifyMessage: respawnToastRef.current, setIsPaused: onPausedChange
        });
      };

      worldHandle = mountPlayableWorldSession({
        activeGame, token, scene, engine, runtime, canvas: canvasEl, followCamera, physics: engine.getPhysicsWorld(),
        onGameResolved: onResolvedGame,
        onExperienceSettings: (exp) => {
          const caps = applyWorldExperienceSettings({ exp, engine, controller, followCamera, avatarRoot: avatar.root, runtime, fallRespawn: fallRespawnRef.current });
          expCapsRef.current = caps; onCapabilities(caps);
          if (!caps.classicChatEnabled) onChatClosed();
        },
        onSpawn: applySpawn,
        onApplySettings: () => {
          profileRef.current = applyGameSettingsToSession(settingsRef.current, { engine, followCamera, runtime, canvas: canvasEl });
        },
        onReady: () => {
          if (cancelled) return;
          onLoadPhase('spawning');
          readyTimer = window.setTimeout(() => { if (!cancelled) onLoadPhase('ready'); }, READY_TRANSITION_MS);
        }
      });

      multiplayer.attach(scene, roomClient);
      engine.setMultiplayerManager(multiplayer);
    } else {
      onLoadPhase('ready');
    }

    profileRef.current = applyGameSettingsToSession(settingsRef.current, { engine, followCamera, runtime, canvas: canvasEl });
    roomClient.connect().then(() => {
      if (!cancelled && worldHandle) multiplayer.notifyRespawn(controller.getPosition(), controller.getFacingAngle());
    }).catch(() => {});
    engine.start();
    if (activeGame?.id) gamesApi.recordPlay(activeGame.id, token).catch(() => {});
    const telemetry = createSessionTelemetryTracker(activeGame?.id ?? activeGame?.slug, userId);

    let lastHudUpdate = 0;
    let lastPolledState = input.poll();

    unsubscribeBeforeRender = engine.onBeforeRender((deltaSec, alpha) => {
      const state = input.poll();
      lastPolledState = state;
      const dt = Math.max(0.001, Math.min(0.05, deltaSec));
      const curr = playerBody.position;
      const distSq = (curr.x - prevPlayerPos.x) ** 2 + (curr.y - prevPlayerPos.y) ** 2 + (curr.z - prevPlayerPos.z) ** 2;
      if (distSq > 9) {
        interpPlayerPos.x = curr.x; interpPlayerPos.y = curr.y; interpPlayerPos.z = curr.z;
      } else {
        interpPlayerPos.x = prevPlayerPos.x + (curr.x - prevPlayerPos.x) * alpha;
        interpPlayerPos.y = prevPlayerPos.y + (curr.y - prevPlayerPos.y) * alpha;
        interpPlayerPos.z = prevPlayerPos.z + (curr.z - prevPlayerPos.z) * alpha;
      }
      pausedVelocity = stepPlayerFrame({
        state, dt, worldReady: worldHandle?.isReady() ?? true,
        worldUpdate: (pos) => worldHandle?.update(pos) ?? true,
        playerBody, controller, followCamera, avatar,
        localPos: localPosRef.current, multiplayer, runtime, pausedVelocity,
        invertCameraY: invertCameraYRef.current, cameraLockMode: settingsRef.current.cameraLockMode, voiceClient: voiceRef.current,
        experienceCapabilities: expCapsRef.current, fallRespawn: fallRespawnRef.current, onFallRespawn: () => respawnRef.current?.(),
        emote: emoteRef, renderPos: interpPlayerPos
      });
    });

    const unsubscribeFps = engine.onFpsUpdate((currentFps, currentFrameMs) => {
      const now = performance.now();
      if (now - lastHudUpdate >= HUD_INTERVAL_MS) {
        lastHudUpdate = now;
        worldHandle?.syncRuntime(runtime);
        onInputSummary(summarizeInput(lastPolledState, controller.getGrounded(), inputLabels));
        onPerfStats(buildPerfSnapshot(engine, currentFps, currentFrameMs, profileRef.current));
        telemetry.recordFps(currentFps);
      }
    });

    const stopResize = observeViewportResize(stageContainer.current, canvasEl, engine);
    const handleFullscreenChange = () => onFullscreenChange(Boolean(document.fullscreenElement));
    const handlePageHide = () => telemetry.flushSessionEnd();
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      telemetry.flushSessionEnd();
      window.clearTimeout(fallbackTimer);
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      stopResize();
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('pagehide', handlePageHide);
      unsubscribeFps(); unsubscribeBeforePhysics(); unsubscribeBeforeRender(); input.detach(); multiplayer.detach();
      runtime?.dispose(); runtimeRef.current = null; controllerRef.current = null; followCameraRef.current = null; respawnRef.current = null;
      onHudState(null); roomClient.disconnect(); worldHandle?.dispose();
      if (scene) scene.remove(avatar.root);
      disposeAvatar(); engine.destroy(); onRoomClient(null);
    };
  }, [activeGame, roomId, inputLabels, token, userId]);

  return { triggerRespawn: () => respawnRef.current?.() };
}
