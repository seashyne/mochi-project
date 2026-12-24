// Shared session core for a running game: adopts the world that is already in the
// scene, runs per-object Lua scripts, dispatches touch triggers and owns HUD/audio.

import { TriggerEvent } from '../physics';
import { SceneBinding } from '../scene/sceneBindings';
import { StudioObject } from '../studio/types';
import { AudioBus } from './audioBus';
import { GameState } from './gameState';
import { RuntimeApiDeps, createPlayerApi, type AnimationBridge } from './luaNodeApi';
import { PLAYER_RADIUS } from './playerBody';
import { createRuntimeNavigation, type RuntimeNavigation } from './runtimeNavigation';
import { createRuntimeAgents, type RuntimeAgents } from './runtimeAgents';
import { WorldOpRelay } from './worldOpRelay';
import type { ReplicationBridge } from '../multiplayer/replicationBridge';
import { LiveNode } from './liveNode';
import { RuntimeWorld } from './objectRegistry';
import { ScriptContext } from './scriptContext';
import { SessionConsole } from './sessionConsole';
import { handlePlayerTrigger, TouchContext } from './touchRules';
import { RuntimeLogSink, RuntimeVec3 } from './types';
import { GameRuntimeOptions } from './gameRuntimeTypes';
import { adoptSyntheticScriptNode, buildTouchContext, createOptionalReplication, createSessionIo, mapNodeErrorLine, shouldAutoRunNode, tickGameWorldUi, type ViewportProjectionSource } from './gameRuntimeHelpers';
import { resolveExperienceCapabilities, type ExperienceSettings, type RuntimeExperienceCapabilities } from './experienceSettingsRuntime';
import { createLightingApi } from './luaLightingApi';
import { WorldUiRuntime } from './worldUiRuntime';
import { BackpackRuntime } from './backpackRuntime';
import { SeatRuntime } from './seatRuntime';
import type { SceneEnvironment } from '../environment/SceneEnvironment';
import type { EnvironmentState } from '../environment/environmentTypes';
import type { PostProcessingPipeline } from '../rendering/PostProcessingPipeline';
import type { PlatformBridgeCallbacks } from './luaPlatformApi';

export class GameRuntime {
  readonly state = new GameState();
  readonly audio = new AudioBus();
  readonly consoleSession: SessionConsole;
  private readonly ownsConsole: boolean;
  readonly world: RuntimeWorld;
  readonly worldUi: WorldUiRuntime;
  readonly backpack: BackpackRuntime;
  readonly seats: SeatRuntime;

  private readonly options: GameRuntimeOptions;
  private viewportSource: ViewportProjectionSource | null = null;
  private readonly contexts = new Map<string, ScriptContext>();
  private readonly pendingScripts = new Set<Promise<void>>();
  private readonly deps: RuntimeApiDeps;
  private readonly navigation: RuntimeNavigation;
  private readonly agents: RuntimeAgents;
  private readonly touch: TouchContext;
  private readonly detachTrigger: (() => void) | null;
  private detachWorldOps: (() => void) | null = null;
  private readonly relay: WorldOpRelay;
  private readonly replication: ReplicationBridge | null;
  private detachTransformDelta: (() => void) | null = null;
  private spawnPoint: RuntimeVec3;
  private elapsed = 0;
  private disposed = false;
  private experienceCapabilities: RuntimeExperienceCapabilities;

  /** Single funnel: every runtime message reaches the terminal and any host sink. */
  private readonly logSink: RuntimeLogSink = (level, message, source, meta) => {
    this.consoleSession.push(level, message, source, meta);
    this.options.log?.(level, message, source, meta);
  };

  constructor(options: GameRuntimeOptions) {
    this.options = options;
    this.experienceCapabilities = resolveExperienceCapabilities(options.experienceSettings);
    // Before deps: the player API hands `player.moveTo` straight to this.
    this.navigation = createRuntimeNavigation(options.player, { agentRadius: PLAYER_RADIUS });
    this.consoleSession = options.consoleSession ?? new SessionConsole();
    this.ownsConsole = !options.consoleSession;
    this.spawnPoint = options.spawnPoint ?? { x: 0, y: 2, z: 0 };
    this.world = new RuntimeWorld(
      options.scene,
      options.physics,
      (node, error) => {
        const message = error instanceof Error ? error.message : String(error);
        this.logSink('error', `Runtime error: ${message}`, node.name, {
          code: node.def.luaScript,
          line: mapNodeErrorLine(node, message)
        });
      },
      {
        onNodeCreated: (node) => this.relay.spawn(node),
        onNodeDestroyed: (node) => this.relay.destroy(node)
      }
    );
    this.relay = new WorldOpRelay(
      this.world,
      options.network,
      (id) => this.disposeContext(id),
      () => this.disposed
    );
    const network = options.network;
    this.replication = createOptionalReplication(network, options.player.id, this.world);
    // NPC keys are object ids or display names, both resolved against the registry.
    // The player is a static body for spacing: agents step around it, never shove it.
    this.agents = createRuntimeAgents(
      (key) => this.world.get(key) ?? this.world.findByName(key) ?? null,
      () => this.navigation.grid(),
      { staticBodies: () => [{ position: options.player.getPosition(), radius: PLAYER_RADIUS }] }
    );
    const io = createSessionIo();
    this.backpack = new BackpackRuntime(this.world);
    this.seats = new SeatRuntime(this.world);
    if (options.avatar) this.backpack.attachAvatar(options.avatar);
    this.deps = {
      world: this.world, player: options.player, audio: this.audio, state: this.state, log: this.logSink,
      setSpawnPoint: (position) => { this.spawnPoint = position; },
      getSpawnPoint: () => this.spawnPoint,
      getTime: () => this.elapsed, network: options.network, navigation: this.navigation,
      agents: this.agents, camera: io.camera, inputService: io.inputService,
      backpack: this.backpack, seats: this.seats, controller: options.controller
    };
    this.deps.playerApi = createPlayerApi(this.deps);
    this.deps.lightingApi = createLightingApi({ state: options.environmentState });
    this.touch = buildTouchContext({
      world: this.world, physics: options.physics, player: options.player, playerApi: this.deps.playerApi,
      state: this.state, audio: this.audio, backpack: this.backpack, seats: this.seats, deps: this.deps
    });
    this.detachTrigger = options.physics.onTrigger(this.handleTrigger);
    this.worldUi = new WorldUiRuntime(this.world, options.physics);
    this.detachWorldOps = this.relay.attach();
    this.detachTransformDelta =
      this.replication && network?.onTransformDelta
        ? network.onTransformDelta((payload, senderId) =>
            this.replication?.receive(payload, senderId)
          )
        : null;
    this.consoleSession.setCommandHandler((code) => this.executeCode(code));
  }

  /**
   * Routes `animation.*` Lua calls to the scene state graph. Called after the
   * world attaches, because the graph only exists once the manifest is parsed.
   * Passing null detaches (world unload).
   */
  setAnimationBridge(bridge: AnimationBridge | null): void {
    this.deps.animation = bridge ?? undefined;
  }

  setPlatformBridge(bridge: PlatformBridgeCallbacks | null): void {
    this.deps.platformBridge = bridge ?? undefined;
  }

  setLightingBridge(
    environment: SceneEnvironment | null,
    pipeline?: PostProcessingPipeline | null,
    state?: EnvironmentState
  ): void {
    this.deps.lightingApi = createLightingApi({ environment, pipeline, state: state ?? environment?.getState() ?? this.options.environmentState });
  }

  /** Connects the active viewport camera and dimensions for 3D World UI and CurrentCamera. */
  setViewportCamera(source: ViewportProjectionSource | null): void {
    this.viewportSource = source;
    this.deps.camera?.bind(source);
  }

  getExperienceCapabilities(): RuntimeExperienceCapabilities { return this.experienceCapabilities; }

  setExperienceCapabilities(settings?: Partial<ExperienceSettings> | null): void {
    this.experienceCapabilities = resolveExperienceCapabilities(settings);
  }

  /** Adopts newly resident objects and drops ones that left the world. */
  sync(objects: StudioObject[], bindings: Map<string, SceneBinding>): void {
    if (this.disposed) return;
    const seen = new Set<string>();
    for (const def of objects) {
      seen.add(def.id);
      if (this.world.get(def.id)) continue;
      const binding = bindings.get(def.id);
      const node = this.world.adopt(def, binding?.mesh ?? null, binding?.body ?? null);
      if (shouldAutoRunNode(def)) void this.startScript(node);
    }
    this.navigation.setObjects(objects);
    this.agents.setObjects(objects);
    for (const node of this.world.getAll()) {
      if (node.dynamic || seen.has(node.id)) continue;
      this.disposeContext(node.id);
      this.world.destroy(node.id);
    }
    this.backpack.syncFromWorld();
  }

  /** Spawns editor objects into this session without running their scripts. */
  seedObjects(objects: StudioObject[]): void {
    if (this.disposed) return;
    for (const def of objects) {
      if (!this.world.get(def.id)) this.world.spawn(def);
    }
    this.world.relinkParents();
    this.backpack.syncFromWorld();
  }

  /** Executes ad-hoc Lua in the live session (terminal command bar or Studio Script Editor). */
  async executeCode(code: string, source = 'Command', targetNodeId?: string | null): Promise<void> {
    const trimmed = code?.trim();
    if (!trimmed || this.disposed) return;
    const existingTarget = targetNodeId ? this.world.get(targetNodeId) : undefined;
    const id = existingTarget ? existingTarget.id : `live_${source.replace(/\W/g, '') || 'command'}`;
    const node = existingTarget ?? adoptSyntheticScriptNode(this.world, id, source, trimmed);
    node.def.luaScript = trimmed;
    this.disposeContext(id);
    this.consoleSession.registerScript(existingTarget ? existingTarget.name : source, trimmed);
    await this.startScript(node);
  }

  /** Runs the world-level manifest script against a synthetic node. */
  runWorldScript(code: string, name = 'World'): void {
    if (!code.trim() || this.world.get('world_script')) return;
    const node = adoptSyntheticScriptNode(this.world, 'world_script', name, code);
    void this.startScript(node);
  }

  /** Pushes script-authored transforms into the scene before the host steps physics. */
  prePhysics(): void {
    if (!this.disposed) this.world.applyAuthoritativeTransforms();
  }

  /** Dispatches onUpdate handlers and coin spin after the host stepped physics. */
  update(dt: number): void {
    if (this.disposed) return;
    this.elapsed += dt;
    // Resume scripts parked in `task.wait` before handlers and agents run.
    for (const context of this.contexts.values()) context.advance();
    // Death and respawn are latched from the health transition, so they fire once
    // per frame however many contexts are running.
    (this.deps.playerApi as { pollSignals?: () => void } | undefined)?.pollSignals?.();
    this.navigation.update(dt);
    this.agents.update(dt);
    this.backpack.step(dt);
    this.replication?.update(dt);
    for (const node of this.world.getAll()) {
      node.dispatchUpdate(dt);
      if (node.def.type === 'coin' && node.visible) node.def.rotation.y += dt * 2.2;
    }
    tickGameWorldUi(this.worldUi, this.viewportSource, dt, this.options.player.getPosition(), this.deps.playerApi, this.options.playerBodyId);
  }

  toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  dispose(): void {
    this.disposed = true;
    this.consoleSession.clearCommandHandler();
    this.detachTrigger?.();
    this.navigation.stop();
    this.agents.stopAll();
    this.detachWorldOps?.();
    this.detachTransformDelta?.();
    this.contexts.forEach((context) => context.dispose());
    this.contexts.clear();
    this.deps.inputService?.dispose();
    this.deps.camera?.bind(null);
    this.worldUi.dispose();
    this.backpack.dispose();
    this.seats.dispose();
    this.world.clear();
    this.audio.dispose();
    this.state.dispose();
    if (this.ownsConsole) this.consoleSession.dispose();
  }

  /** Resolves once every started script has finished loading and run. */
  async whenIdle(): Promise<void> {
    while (this.pendingScripts.size) await Promise.all(this.pendingScripts);
  }

  get hasWaitingScripts(): boolean {
    return Array.from(this.contexts.values()).some(context => context.isWaiting);
  }

  private startScript(node: LiveNode): Promise<void> {
    const code = node.def.luaScript?.trim();
    if (!code) return Promise.resolve();
    this.consoleSession.registerScript(node.name, code);
    const context = new ScriptContext({ node, code, deps: this.deps, state: this.options.environmentState });
    this.contexts.set(node.id, context);
    const pending = context.start().finally(() => { this.pendingScripts.delete(pending); });
    this.pendingScripts.add(pending);
    return pending;
  }

  private disposeContext(nodeId: string): void {
    this.contexts.get(nodeId)?.dispose();
    this.contexts.delete(nodeId);
  }

  private handleTrigger = (event: TriggerEvent): void => {
    handlePlayerTrigger(event, this.options.playerBodyId, this.touch);
  };
}
