// Orchestrates one playtest session: scene, physics, player, live world, Lua contexts
// and the fixed-order tick that keeps all of them in sync.

import { defaultReactLuaStore } from '../lua/reactLuaBridge';
import { defaultGuiStore } from '../gui/guiStore';
import { PhysicsWorld, TriggerEvent } from '../physics';
import { StudioObject } from '../studio/types';
import { AudioBus } from './audioBus';
import { GameState } from './gameState';
import { RuntimeApiDeps, createPlayerApi } from './luaNodeApi';
import { PLAYER_RADIUS } from './playerBody';
import { createRuntimeNavigation } from './runtimeNavigation';
import { createRuntimeAgents, type RuntimeAgents } from './runtimeAgents';
import { RuntimeWorld } from './objectRegistry';
import { PLAYER_BODY_ID, PlaytestPlayer } from './playtestPlayer';
import { createPlaytestScene, PlaytestSceneBundle } from './playtestScene';
import { STARTER_ENVIRONMENT, type EnvironmentState } from '../environment/environmentTypes';
import { createLightingApi } from './luaLightingApi';
import { ScriptContext } from './scriptContext';
import { SessionConsole } from './sessionConsole';
import { createSessionIo, mapNodeErrorLine } from './gameRuntimeHelpers';
import { handlePlayerTrigger } from './touchRules';
import { DEFAULT_PLAYER_SPAWN, RuntimeLogSink, RuntimeVec3 } from './types';
import { collectSpawnPoints, resolveSpawnPoint } from '../scene/spawnResolver';
import { respawnCharacterAtWorldSpawn } from './respawnPlayer';
import { applySettingsToEngine, type EngineSettingsValues } from './applyEngineSettings';
import { addPlaytestFloorBody, applyExperienceSettingsToRuntime, FallRespawnTracker, resolveExperienceCapabilities, runAdHocPlaytestCode, startPlaytestScripts, stepPlaytestPlayerAndCamera, type RuntimeExperienceCapabilities } from './playtestHelpers';
import type { ExperienceSettings } from '../studio/experienceSettings';
import { AdvancedFeatureRuntime } from '../studio/advancedRuntime';
import { BackpackRuntime } from './backpackRuntime';
import { SeatRuntime } from './seatRuntime';
import { WorldUiRuntime } from './worldUiRuntime';
import { PlaytestSoundLoop } from './playtestSoundLoop';
import { PlaytestPhysicsStep } from './playtestPhysicsStep';
import { PlaytestProfiler, type PlaytestPerfStats } from './playtestProfiler';
import { animateSceneLights } from '../studio/lightTypes';

export interface PlaytestRuntimeOptions {
  canvas: HTMLCanvasElement;
  objects: StudioObject[];
  title?: string;
  environment?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  scriptCode?: string;
  onLog?: RuntimeLogSink;
}

export class PlaytestRuntime {
  readonly state = new GameState();
  readonly consoleSession = new SessionConsole();
  private readonly audio = new AudioBus();
  private readonly sounds = new PlaytestSoundLoop(this.audio);
  private readonly profiler = new PlaytestProfiler();
  private readonly physics = new PhysicsWorld();
  private readonly playerPhysics = new PlaytestPhysicsStep();
  private readonly options: PlaytestRuntimeOptions;
  private readonly contexts: ScriptContext[] = [];
  private bundle: PlaytestSceneBundle | null = null;
  private world: RuntimeWorld | null = null;
  private player: PlaytestPlayer | null = null;
  private detachControls: (() => void) | null = null;
  private detachTriggers: (() => void) | null = null;
  private frame = 0;
  private lastTime = 0;
  private simTime = 0;
  private running = false;
  private spawnPoint: RuntimeVec3 = { ...DEFAULT_PLAYER_SPAWN };
  private deps: RuntimeApiDeps | null = null;
  private features: AdvancedFeatureRuntime | null = null;
  private backpack: BackpackRuntime | null = null;
  private seats: SeatRuntime | null = null;
  private worldUi: WorldUiRuntime | null = null;
  private navigation: ReturnType<typeof createRuntimeNavigation> | null = null;
  private agents: RuntimeAgents | null = null;
  private readonly fallRespawn: FallRespawnTracker;
  private experienceCapabilities: RuntimeExperienceCapabilities;
  private readonly logSink: RuntimeLogSink = (level, message, source, meta) => {
    this.consoleSession.push(level, message, source, meta);
    this.options.onLog?.(level, message, source, meta);
  };
  constructor(options: PlaytestRuntimeOptions) {
    this.options = options;
    this.fallRespawn = new FallRespawnTracker(options.experienceSettings);
    this.experienceCapabilities = resolveExperienceCapabilities(options.experienceSettings);
    this.consoleSession.setCommandHandler((code) => this.executeCode(code));
  }
  getExperienceCapabilities(): RuntimeExperienceCapabilities { return this.experienceCapabilities; }
  setExperienceCapabilities(s?: Partial<ExperienceSettings> | null): void {
    this.experienceCapabilities = resolveExperienceCapabilities(s);
    this.fallRespawn.configure(s);
  }
  async executeCode(code: string): Promise<void> {
    if (!this.world || !this.deps || !this.running || !this.bundle) return;
    await runAdHocPlaytestCode({
      code, world: this.world, deps: this.deps,
      consoleSession: this.consoleSession, contexts: this.contexts, environment: this.bundle.environment
    });
  }

  async start(): Promise<void> {
    if (this.running) return;
    const { canvas, objects } = this.options;

    defaultReactLuaStore.getHudElements().forEach((element) => defaultReactLuaStore.removeHud(element.id));
    defaultReactLuaStore.hideDialogue();
    // A playtest starts from an empty interface: the previous run's ScreenGuis must
    // not survive into this one.
    defaultGuiStore.reset();
    this.state.reset();

    const envState = this.options.environment ?? STARTER_ENVIRONMENT;
    const bundle = createPlaytestScene(canvas, envState);
    this.bundle = bundle;
    const world = new RuntimeWorld(bundle.scene, this.physics, (node, error) => {
      const message = error instanceof Error ? error.message : String(error);
      this.logSink('error', `Runtime error: ${message}`, node.name, {
        code: node.def.luaScript,
        line: mapNodeErrorLine(node, message)
      });
    });
    this.world = world;

    addPlaytestFloorBody(this.physics, objects);

    const spawns = collectSpawnPoints(objects);
    this.spawnPoint = spawns.length > 0 ? resolveSpawnPoint(spawns) : { ...DEFAULT_PLAYER_SPAWN };
    objects.forEach((obj) => world.spawn(obj));
    world.relinkParents();
    this.features = new AdvancedFeatureRuntime(bundle.scene, this.physics);
    this.features.mount(objects);
    this.sounds.mount(objects);
    this.profiler.reset();
    this.spawnPoint = this.features.resolveSafeSpawnPosition(this.spawnPoint);
    this.worldUi = new WorldUiRuntime(world, this.physics);

    const player = new PlaytestPlayer(this.physics, bundle.scene, this.spawnPoint);
    this.player = player;
    applyExperienceSettingsToRuntime({ settings: this.options.experienceSettings, physics: this.physics, controller: player.controller, followCamera: bundle.followCamera, avatarRoot: player.avatar.root, runtime: this });
    this.backpack = new BackpackRuntime(world);
    this.backpack.attachAvatar(player.avatar);
    player.bindBackpack(this.backpack);
    this.backpack.syncFromWorld();
    this.seats = new SeatRuntime(world);
    bundle.followCamera.setTarget(player.getPosition());
    bundle.followCamera.teleportToTarget();
    this.detachControls = bundle.attachControls();
    this.detachTriggers = this.physics.onTrigger(this.handleTrigger);

    const navigation = createRuntimeNavigation(player, { agentRadius: PLAYER_RADIUS });
    navigation.setObjects(objects);
    this.navigation = navigation;
    this.agents = createRuntimeAgents((key) => world.get(key) ?? world.findByName(key) ?? null, () => navigation.grid(), {
      staticBodies: () => [{ position: player.getPosition(), radius: PLAYER_RADIUS }]
    });
    this.agents.setObjects(objects);
    const io = createSessionIo();
    io.camera.bind({ getCamera: () => bundle.camera, getSize: () => ({ width: canvas.clientWidth || 800, height: canvas.clientHeight || 500 }), followCamera: bundle.followCamera });
    const deps: RuntimeApiDeps = {
      world, player, audio: this.audio, state: this.state, log: this.logSink,
      setSpawnPoint: (position: RuntimeVec3) =>
        player.setSpawnPoint(this.features ? this.features.resolveSafeSpawnPosition(position) : position),
      getSpawnPoint: () => player.getSpawnPoint(),
      getTime: () => this.simTime, navigation, agents: this.agents, camera: io.camera,
      inputService: io.inputService, backpack: this.backpack ?? undefined,
      seats: this.seats ?? undefined, controller: player.controller,
      onTerrainUpdated: (obj) => this.features?.rebuildTerrain(obj)
    };
    deps.playerApi = createPlayerApi(deps);
    deps.lightingApi = createLightingApi({ environment: bundle.environment, state: envState, pipeline: bundle.pipeline });
    this.deps = deps;

    await startPlaytestScripts({
      world, deps, consoleSession: this.consoleSession, contexts: this.contexts,
      state: this.bundle.environment.getState(), mainScriptCode: this.options.scriptCode
    });

    this.running = true;
    this.lastTime = performance.now();
    this.playerPhysics.reset(player);
    this.frame = requestAnimationFrame(this.tick);
    this.logSink('info', `Session live — ${world.count()} objects, ${this.contexts.length} scripts`, 'runtime');
  }

  /** Rebuilds the session from scratch, keeping the same HUD/state subscriptions. */
  async restart(): Promise<void> {
    this.teardown();
    await this.start();
  }

  /** Respawns the character cleanly at a Studio SpawnLocation without tearing down Lua/WebGL. */
  respawn(notifyMessage = 'Respawned at SpawnLocation'): void {
    if (!this.world || !this.player || !this.bundle) return;
    this.fallRespawn.reset();
    respawnCharacterAtWorldSpawn({
      world: this.world, controller: this.player.controller, followCamera: this.bundle.followCamera,
      player: this.player, audio: this.audio, state: this.state, fallbackSpawn: this.spawnPoint,
      notifyMessage, onSyncVisual: (pos) => this.player?.mesh.position.set(pos.x, pos.y, pos.z)
    });
    this.playerPhysics.reset(this.player);
  }

  /** Applies shared Player/Studio user settings (audio buses, spatial audio, camera, graphics). */
  applySettings(settings: EngineSettingsValues): void {
    if (!this.bundle) return;
    applySettingsToEngine(settings, { renderer: this.bundle.renderer, camera: this.bundle.camera, pipeline: this.bundle.pipeline, followCamera: this.bundle.followCamera, audio: this.audio });
  }

  toggleMute(): boolean { const next = !this.audio.isMuted(); this.audio.setMuted(next); return next; }
  getPerformanceStats(): PlaytestPerfStats { return this.profiler.snapshot(); }
  dispose(): void { this.teardown(); this.consoleSession.clearCommandHandler(); this.audio.dispose(); this.state.dispose(); this.consoleSession.dispose(); }

  private teardown(): void {
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.detachTriggers?.(); this.detachTriggers = null;
    this.detachControls?.(); this.detachControls = null;
    this.contexts.forEach((c) => c.dispose()); this.contexts.length = 0;
    this.navigation?.stop(); this.navigation = null;
    this.agents?.stopAll(); this.agents = null;
    this.player?.dispose(); this.player = null;
    this.features?.dispose(); this.features = null;
    this.sounds.dispose(); this.profiler.reset();
    this.backpack?.dispose(); this.backpack = null;
    this.seats?.dispose(); this.seats = null;
    this.worldUi?.dispose(); this.worldUi = null;
    this.deps?.inputService?.dispose(); this.deps?.camera?.bind(null);
    this.world?.clear(); this.world = null;
    this.physics.clear(); this.bundle?.dispose(); this.bundle = null;
    this.deps = null; this.simTime = 0; this.fallRespawn.reset();
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);

    const world = this.world;
    const player = this.player;
    const bundle = this.bundle;
    if (!world || !player || !bundle) return;

    const tFrame = performance.now();
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0), 0.05);
    this.lastTime = now;
    this.simTime += dt;
    const tScript0 = performance.now();
    (this.deps?.playerApi as { pollSignals?: () => void } | undefined)?.pollSignals?.();
    this.contexts.forEach((context) => context.advance());
    const tPhys0 = performance.now();
    this.playerPhysics.advance(dt, this.physics, world, player, bundle.followCamera, this.seats, this.experienceCapabilities.cameraMode);
    const physicsMs = performance.now() - tPhys0;
    player.syncVisual(dt, this.playerPhysics.displayPosition);
    this.navigation?.update(dt);
    this.agents?.update(dt);
    this.features?.update(dt);
    animateSceneLights(bundle.scene, this.simTime); bundle.tickAnimations(dt);
    for (const node of world.getAll()) {
      node.dispatchUpdate(dt);
      if (node.def.type === 'coin' && node.visible) node.def.rotation.y += dt * 2.2;
    }
    const scriptMs = Math.max(0, performance.now() - tScript0 - physicsMs);

    stepPlaytestPlayerAndCamera({
      dt, player, followCamera: bundle.followCamera, seats: this.seats, features: this.features,
      fallRespawn: this.fallRespawn, capabilities: this.experienceCapabilities,
      onRespawn: () => this.respawn('Respawned after falling'),
      onCountdown: (sec) => this.state.notify(`Respawning in ${Math.ceil(sec)}s`, Math.min(sec, 3)),
      skipPlayerUpdate: true
    });
    this.backpack?.step(dt);
    const position = player.getPosition();
    this.features?.updateStreamingFocus(position.x, position.z);
    this.sounds.update(dt, position);
    bundle.followCamera.setTarget(this.playerPhysics.displayPosition);
    this.audio.setListener(position, bundle.followCamera.getYaw());
    bundle.followCamera.update(bundle.camera, dt);
    bundle.environment.update(dt, bundle.camera.position, position);
    this.worldUi?.update({
      dt, camera: bundle.camera, playerPosition: position, playerApi: this.deps?.playerApi,
      viewportWidth: this.options.canvas.clientWidth || 800, viewportHeight: this.options.canvas.clientHeight || 500, playerBodyId: PLAYER_BODY_ID
    });
    bundle.pipeline.render();
    const info = bundle.renderer.info.render;
    this.profiler.recordFrame({
      dtSec: dt, frameMs: performance.now() - tFrame, physicsMs, scriptMs,
      drawCalls: info.calls, triangles: info.triangles,
      objectCount: world.count(), bodyCount: this.physics.getAllBodies().length, activeScripts: this.contexts.length
    });
  };

  private handleTrigger = (event: TriggerEvent): void => {
    if (!this.world || !this.player || !this.deps?.playerApi) return;
    handlePlayerTrigger(event, PLAYER_BODY_ID, {
      world: this.world, physics: this.physics, player: this.player, playerApi: this.deps.playerApi,
      state: this.state, audio: this.audio, backpack: this.backpack ?? undefined, seats: this.seats ?? undefined,
      controller: this.player.controller, onJumpPad: () => this.player?.controller.applyJumpPadImpulse(18)
    });
  };
}
