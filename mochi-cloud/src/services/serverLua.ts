// Server-side Luau with compatibility interpreter, JS handlers, event
// allowlisting and replicated state.
import { joinSnapshot } from './lua/roomSnapshot';
import { runRoomLuau } from './lua/luauRoom';

import { createLuaSandbox, type LuaSandbox } from './lua/luaSandbox';
import type { LuaRuntimeClock } from './lua/luaRuntimeClock';
import type { ServerPlayerSignals } from './lua/luaPlayersService';
import type { ServerPlatformHost } from './lua/luaPlatformServices';
import { buildPlayerTable } from './lua/luaPlayerTable';

export interface ServerPlayer {
  id: string;
  username: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface ServerLuaCallbacks {
  onFireClient: (playerId: string, eventName: string, data: unknown) => void;
  onBroadcast: (eventName: string, data: unknown) => void;
  onStateReplicate: (key: string, value: unknown) => void;
  onPlayerDataGet: (playerId: string, key: string) => unknown;
  onPlayerDataSet: (playerId: string, key: string, value: unknown) => void;
  platform?: ServerPlatformHost;
}

export type ServerEventHandler = (player: ServerPlayer, data: Record<string, unknown>) => void;
export type ServerInvokeHandler = (player: ServerPlayer, data: unknown) => unknown;

export interface ServerLuaOptions {
  maxSteps?: number;
  maxDepth?: number;
}

export class ServerLuaRuntime {
  private logs: Array<{ level: 'info' | 'warn' | 'error'; message: string; timestamp: number }> = [];
  private jsHandlers: Map<string, ServerEventHandler> = new Map();
  private jsInvokers: Map<string, ServerInvokeHandler> = new Map();
  private replicatedState: Map<string, unknown> = new Map();
  private players: Map<string, ServerPlayer> = new Map();
  private callbacks: ServerLuaCallbacks;
  private scriptCode = '';
  private loadId = 0;
  private sandbox: LuaSandbox | null = null;
  private clock: LuaRuntimeClock | null = null;
  private playerSignals: ServerPlayerSignals | null = null;
  private runtimeScheduledHandler: (() => void) | null = null;
  private allowlist: Set<string> | null = null;

  constructor(callbacks?: Partial<ServerLuaCallbacks>, private readonly options: ServerLuaOptions = {}) {
    this.callbacks = {
      onFireClient: callbacks?.onFireClient || (() => {}),
      onBroadcast: callbacks?.onBroadcast || (() => {}),
      onStateReplicate: callbacks?.onStateReplicate || (() => {}),
      onPlayerDataGet: callbacks?.onPlayerDataGet || (() => null),
      onPlayerDataSet: callbacks?.onPlayerDataSet || (() => {}),
      platform: callbacks?.platform
    };
  }

  public setCallbacks(callbacks: Partial<ServerLuaCallbacks>): void {
    if (callbacks.onFireClient) this.callbacks.onFireClient = callbacks.onFireClient;
    if (callbacks.onBroadcast) this.callbacks.onBroadcast = callbacks.onBroadcast;
    if (callbacks.onStateReplicate) this.callbacks.onStateReplicate = callbacks.onStateReplicate;
    if (callbacks.onPlayerDataGet) this.callbacks.onPlayerDataGet = callbacks.onPlayerDataGet;
    if (callbacks.onPlayerDataSet) this.callbacks.onPlayerDataSet = callbacks.onPlayerDataSet;
  }

  // Declared remote events from the game manifest. When set, anything else is
  // rejected before it can reach script handlers.
  public setEventAllowlist(eventNames: string[] | null): void {
    this.allowlist = eventNames && eventNames.length > 0
      ? new Set(eventNames.map((name) => name.trim()).filter(Boolean))
      : null;
  }

  public getEventAllowlist(): string[] | null {
    return this.allowlist ? Array.from(this.allowlist) : null;
  }

  public setPlayers(playerList: ServerPlayer[]): void {
    this.players.clear();
    for (const player of playerList) this.players.set(player.id, player);
  }

  public addPlayer(player: ServerPlayer): void {
    this.players.set(player.id, player);
    this.dispatchLifecycle('PlayerAdded', player);
    this.playerSignals?.fireAdded(buildPlayerTable(player, this.callbacks));
  }

  public removePlayer(playerId: string): void {
    const player = this.players.get(playerId);
    // Let the script persist anything it wants before the record disappears.
    if (player) this.dispatchLifecycle('PlayerRemoving', player);
    if (player) this.playerSignals?.fireRemoving(buildPlayerTable(player, this.callbacks));
    this.players.delete(playerId);
  }

  private dispatchLifecycle(name: 'PlayerAdded' | 'PlayerRemoving', player: ServerPlayer): void {
    const interpreter = this.sandbox?.interpreter;
    const handler = interpreter?.lifecycle.get(name);
    if (!interpreter || !handler) return;
    try {
      interpreter.invoke(handler, [buildPlayerTable(player, this.callbacks)], name);
    } catch (err) {
      this.log('error', `Error in ${name}: ${this.messageOf(err)}`);
    }
  }

  public registerHandler(eventName: string, handler: ServerEventHandler): void {
    this.jsHandlers.set(eventName, handler);
  }

  public registerInvoker(name: string, handler: ServerInvokeHandler): void {
    this.jsInvokers.set(name, handler);
  }

  public async loadScript(luaCode: string): Promise<{ success: boolean; error?: string }> {
    this.scriptCode = luaCode;
    const current = ++this.loadId;
    const sandbox = createLuaSandbox(
      {
        print: (message) => this.log('info', message),
        fireClient: (playerId, eventName, data) =>
          this.callbacks.onFireClient(playerId, eventName, data),
        broadcast: (eventName, data) => this.callbacks.onBroadcast(eventName, data),
        setState: (key, value) => this.setState(key, value),
        getState: (key) => this.replicatedState.get(key) ?? null,
        playerCount: () => this.players.size,
        getPlayers: () => Array.from(this.players.values()).map((player) => buildPlayerTable(player, this.callbacks)),
        platform: this.callbacks.platform,
        onRuntimeScheduled: () => this.runtimeScheduledHandler?.()
      },
      this.options
    );

    const result = /^\s*--!lua54\b/m.test(luaCode)
      ? sandbox.run(luaCode)
      : await runRoomLuau(luaCode, sandbox.interpreter, this.options, () => current === this.loadId);
    if (current !== this.loadId) return { success: false, error: 'Room script superseded' };
    this.sandbox = result.ok ? sandbox : null;
    this.clock = this.sandbox?.clock ?? null;
    this.playerSignals = this.sandbox?.playerSignals ?? null;
    if (!result.ok) {
      this.log('error', `Server Lua Error: ${result.error}`);
      return { success: false, error: result.error };
    }
    return { success: true };
  }

  /** Advances RunService, task and TweenService from the room heartbeat. */
  public advanceRuntime(dt: number): void {
    this.clock?.advance(dt);
  }

  /** Registers a wakeup hook fired when a timer or tween is queued. */
  public setRuntimeScheduledHandler(handler: (() => void) | null): void {
    this.runtimeScheduledHandler = handler;
  }

  /** Whether a heartbeat tick would run anything. */
  public get hasRuntimeWork(): boolean {
    return this.clock?.hasWork ?? false;
  }

  /** Seconds until the next timer/tween boundary, or null when idle. */
  public nextRuntimeDueIn(): number | null {
    return this.clock?.nextDueIn() ?? null;
  }

  public getHandlerNames(): string[] {
    const names = new Set<string>(this.jsHandlers.keys());
    for (const name of this.sandbox?.interpreter.handlerNames() ?? []) names.add(name);
    return Array.from(names);
  }

  // Dispatch an incoming client RPC to the Lua OnServerEvent handler, or to
  // OnServerInvoke when carrying a `__mochi_invoke_id` correlation envelope.
  public dispatchServerEvent(playerId: string, eventName: string, data: unknown): boolean {
    if (data && typeof data === 'object' && '__mochi_invoke_id' in data) {
      const envelope = data as { __mochi_invoke_id?: unknown; payload?: unknown };
      const id = String(envelope.__mochi_invoke_id ?? '');
      const reply = this.invokeServerFunction(playerId, eventName, envelope.payload);
      this.callbacks.onFireClient(playerId, '__mochi_invoke_reply', { id, ...reply });
      return reply.ok;
    }
    if (this.allowlist && !this.allowlist.has(eventName)) {
      this.log('warn', `Rejected undeclared remote event "${eventName}" from ${playerId}`);
      return false;
    }

    const player =
      this.players.get(playerId) ?? { id: playerId, username: `Player_${playerId.slice(0, 4)}` };

    const jsHandler = this.jsHandlers.get(eventName);
    if (jsHandler) {
      try {
        jsHandler(player, (data && typeof data === 'object' ? data : { value: data }) as Record<string, unknown>);
        return true;
      } catch (err) {
        this.log('error', `Error in OnServerEvent(${eventName}): ${this.messageOf(err)}`);
        return false;
      }
    }

    if (this.sandbox?.interpreter.hasHandler(eventName)) {
      try {
        return this.sandbox.interpreter.dispatch(eventName, player, data, buildPlayerTable(player, this.callbacks));
      } catch (err) {
        this.log('error', `Error in OnServerEvent(${eventName}): ${this.messageOf(err)}`);
        return false;
      }
    }

    return false;
  }

  public invokeServerFunction(
    playerId: string,
    name: string,
    data: unknown
  ): { ok: boolean; value?: unknown; error?: string } {
    if (this.allowlist && !this.allowlist.has(name)) {
      return { ok: false, error: `Undeclared remote function "${name}"` };
    }
    const player =
      this.players.get(playerId) ?? { id: playerId, username: `Player_${playerId.slice(0, 4)}` };
    const jsInvoker = this.jsInvokers.get(name);
    if (jsInvoker) {
      try {
        return { ok: true, value: jsInvoker(player, data) };
      } catch (err) {
        const msg = this.messageOf(err);
        this.log('error', `Error in OnServerInvoke(${name}): ${msg}`);
        return { ok: false, error: msg };
      }
    }
    const interpreter = this.sandbox?.interpreter;
    if (interpreter?.invokers.has(name)) {
      try {
        const res = interpreter.invokeServerHandler(name, player, data, buildPlayerTable(player, this.callbacks));
        return { ok: true, value: res.value };
      } catch (err) {
        const msg = this.messageOf(err);
        this.log('error', `Error in OnServerInvoke(${name}): ${msg}`);
        return { ok: false, error: msg };
      }
    }
    return { ok: false, error: `No OnServerInvoke handler registered for "${name}"` };
  }

  public getState(key: string): unknown {
    return this.replicatedState.get(key);
  }

  public setState(key: string, value: unknown): void {
    this.replicatedState.set(key, value);
    this.callbacks.onStateReplicate(key, value);
  }

  public getAllState(): Record<string, unknown> {
    return Object.fromEntries(this.replicatedState.entries());
  }

  public joinSnapshot(): Record<string, unknown> {
    return joinSnapshot(this.replicatedState);
  }

  public getLogs() {
    return [...this.logs];
  }

  public getScriptCode(): string {
    return this.scriptCode;
  }

  private log(level: 'info' | 'warn' | 'error', message: string): void {
    this.logs.push({ level, message, timestamp: Date.now() });
  }

  private messageOf(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
