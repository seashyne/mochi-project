// One isolated Lua VM per script. Each VM gets its own `script.parent` binding, so a
// coin script and a hazard script can never see each other's locals or globals.
//
// Backed by a multi-coroutine scheduler (luaPreludeScheduler.ts) so `task.wait`,
// `task.spawn`, `task.delay`, and `RemoteFunction:InvokeServer` can all suspend and
// resume concurrently.

import { LuaFactory, LuaEngine as WasmoonEngine } from 'wasmoon';
import { buildRuntimeGlobals } from './luaGlobals';
import { RuntimeApiDeps } from './luaNodeApi';
import { LiveNode } from './liveNode';
import { composeScript } from './luaPrelude';
import { EnvironmentState, STARTER_ENVIRONMENT } from '../environment/environmentTypes';
import { setActiveCFrameFactory } from './cframeBridge';
import { parseLuaErrorLine } from './sessionConsole';
import { formatLuaArgs } from './types';

import { usesLuau } from './luauMode';
import type { LuauVm } from './luauVm';

const sharedFactory = new LuaFactory();

export interface ScriptContextOptions {
  node: LiveNode;
  code: string;
  deps: RuntimeApiDeps;
  state?: EnvironmentState;
}

export class ScriptContext {
  readonly node: LiveNode;
  private readonly code: string;
  private readonly deps: RuntimeApiDeps;
  private readonly state: EnvironmentState;
  private engine: WasmoonEngine | LuauVm | null = null;
  private stepFn: (() => unknown) | null = null;
  private tickFn: ((now: number) => unknown) | null = null;
  private resolveAwaitFn: ((reqId: string, ok: boolean, value: unknown) => unknown) | null = null;
  private lineOffset = 0;
  private activeCoroutines = false;
  private disposed = false;
  private started = false;
  private requestSeq = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** This VM's CFrame factory. Published while the script runs, cleared after. */
  private cframeFactory: ((...args: number[]) => unknown) | null = null;

  constructor(options: ScriptContextOptions) {
    this.node = options.node;
    this.code = options.code;
    this.deps = options.deps;
    this.state = options.state ?? STARTER_ENVIRONMENT;
  }

  get isRunning(): boolean {
    return this.started && !this.disposed;
  }

  /** True while the script or any spawned coroutine is suspended in `task.wait` or an async invoke. */
  get isWaiting(): boolean {
    return this.activeCoroutines && !this.disposed;
  }

  async start(): Promise<void> {
    if (this.started || this.disposed) return;
    this.started = true;
    try {
      const native = usesLuau(this.code);
      const engine = native
        ? await (await import('./luauVm')).createLuauVm(this.code, this.node.name)
        : await sharedFactory.createEngine();
      if (this.disposed) {
        engine.global.close();
        return;
      }
      this.engine = engine;
      engine.global.set('print', (...args: unknown[]) => this.deps.log('info', formatLuaArgs(args), this.node.name));
      engine.global.set('warn', (...args: unknown[]) => this.deps.log('warn', formatLuaArgs(args), this.node.name));
      engine.global.set('__mochi_on_task_error', (message: unknown) => this.reportError(String(message ?? 'script error')));
      engine.global.set('__taskSchedule', (seconds: unknown, fn: unknown) => {
        if (typeof fn === 'function') this.scheduleCallback(Number(seconds) || 0, fn as () => void);
      });
      engine.global.set('__mochi_start_invoke', (remoteName: unknown, payload: unknown) => {
        return this.startRemoteInvoke(String(remoteName ?? ''), payload);
      });

      const globals = buildRuntimeGlobals(this.node, this.deps);
      for (const [key, value] of Object.entries(globals)) {
        engine.global.set(key, value);
      }

      const composed = composeScript(this.code, this.state, native);
      this.lineOffset = composed.lineOffset;
      this.node.scriptLineOffset = composed.lineOffset;
      await engine.doString(composed.chunk);

      const step = engine.global.get('__mochi_step');
      const tick = engine.global.get('__mochi_tick');
      const resolveAwait = engine.global.get('__mochi_resolve_await');
      if (typeof step !== 'function') return;
      this.stepFn = step as () => unknown;
      this.tickFn = typeof tick === 'function' ? (tick as (now: number) => unknown) : null;
      this.resolveAwaitFn = typeof resolveAwait === 'function'
        ? (resolveAwait as (reqId: string, ok: boolean, value: unknown) => unknown)
        : null;

      const cframe = engine.global.get('__mochi_cframe');
      this.cframeFactory = typeof cframe === 'function' ? (cframe as (...args: number[]) => unknown) : null;
      this.step();
    } catch (err) {
      this.reportError(err);
    }
  }

  /** Resumes any coroutine whose `task.wait` or `task.delay` has elapsed. Call once per frame. */
  advance(): void {
    if (!this.tickFn || this.disposed) return;
    this.withCFrameFactory(() => {
      const hasActive = this.tickFn?.(this.deps.getTime());
      this.activeCoroutines = Boolean(hasActive);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.activeCoroutines = false;
    this.stepFn = null;
    this.tickFn = null;
    this.resolveAwaitFn = null;
    this.cframeFactory = null;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    if (!this.engine) return;
    try {
      this.engine.global.close();
    } catch {
      // Context may already be torn down by wasmoon.
    }
    this.engine = null;
  }

  private startRemoteInvoke(remoteName: string, payload: unknown): string {
    this.requestSeq += 1;
    const reqId = `inv_${this.requestSeq}`;
    this.activeCoroutines = true;
    const invoke = this.deps.network?.invokeServer;
    if (!invoke) {
      queueMicrotask(() => this.resumeAwait(reqId, false, `RemoteFunction "${remoteName}" has no active server`));
      return reqId;
    }
    Promise.resolve()
      .then(() => invoke(remoteName, payload))
      .then(
        (value) => this.resumeAwait(reqId, true, value),
        (err) => this.resumeAwait(reqId, false, err instanceof Error ? err.message : String(err))
      );
    return reqId;
  }

  /**
   * Lets a host-side API hand a Promise to the script's `await` mechanism:
   * the prelude yields on the returned request id and resumes with the value.
   */
  scheduleAwait(work: Promise<unknown>): string {
    this.requestSeq += 1;
    const reqId = `awa_${this.requestSeq}`;
    this.activeCoroutines = true;
    work.then(
      (value) => this.resumeAwait(reqId, true, value),
      (err) => this.resumeAwait(reqId, false, err instanceof Error ? err.message : String(err))
    );
    return reqId;
  }

  private resumeAwait(reqId: string, ok: boolean, value: unknown): void {
    if (this.disposed || !this.resolveAwaitFn) return;
    this.withCFrameFactory(() => {
      this.resolveAwaitFn?.(reqId, ok, value);
      const hasActive = this.engine?.global.get('__mochi_has_active');
      this.activeCoroutines = typeof hasActive === 'function' ? Boolean((hasActive as () => unknown)()) : false;
    });
  }

  private step(): void {
    const stepFn = this.stepFn;
    if (!stepFn || this.disposed) return;

    let raw: unknown;
    this.withCFrameFactory(() => {
      raw = stepFn();
    });
    const result = (raw ?? {}) as { ok?: boolean; active?: boolean };
    this.activeCoroutines = Boolean(result.active);
  }

  private withCFrameFactory(work: () => void): void {
    setActiveCFrameFactory(this.cframeFactory);
    try {
      work();
    } catch (err) {
      this.reportError(err);
    } finally {
      setActiveCFrameFactory(null);
    }
  }

  private scheduleCallback(seconds: number, fn: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (this.disposed) return;
      this.withCFrameFactory(() => fn());
    }, Math.max(0, seconds) * 1000);
    this.timers.add(timer);
  }

  private reportError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    const reported = parseLuaErrorLine(message);
    this.deps.log('error', `Script error: ${message}`, this.node.name, {
      code: this.code,
      line: reported === undefined ? undefined : Math.max(1, reported - this.lineOffset)
    });
  }
}
