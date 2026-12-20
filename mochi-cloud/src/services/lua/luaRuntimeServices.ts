// Authoritative server runtime services: Enum, TweenInfo, TweenService,
// RunService, task and HttpService. All time-driven work goes through one
// LuaRuntimeClock so the room owns exactly one heartbeat.

import type { LuaInterpreter } from './luaInterpreter';
import { LuaRuntimeError, LuaTable, MultiValue, nativeFn, toJS, type LuaValue } from './luaValues';
import { EASING_DIRECTIONS, EASING_STYLES, PLAYBACK_STATES, easeValue } from './luaEasing';
import { smoothDampLua } from './luaTweenValues';
import { createTween } from './luaTween';
import { messageOf, type LuaInvoker } from './luaSignal';
import { LuaRuntimeClock } from './luaRuntimeClock';
import { installServerPlayersService, type ServerPlayerSignals } from './luaPlayersService';

export interface ServerRuntimeInstall {
  clock: LuaRuntimeClock;
  services: Record<string, LuaTable>;
  playerSignals: ServerPlayerSignals;
}

function enumTable(names: string[]): LuaTable {
  const table = new LuaTable();
  for (const name of names) table.set(name, name);
  return table;
}

function stripSelf(self: LuaTable, args: LuaValue[]): LuaValue[] {
  return args[0] === self ? args.slice(1) : args;
}

function numericOr(value: LuaValue | undefined, fallback: number): number {
  if (value === undefined || value === null) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function callable(value: LuaValue | undefined): LuaValue | null {
  return value && typeof value === 'object' && 'kind' in value ? value : null;
}

export function installServerRuntimeServices(
  interpreter: LuaInterpreter,
  onError: (message: string) => void = () => {},
  getPlayers: () => LuaTable[] = () => [],
  onScheduled: () => void = () => {}
): ServerRuntimeInstall {
  const invoke: LuaInvoker = (fn, args, label) => {
    try {
      interpreter.invoke(fn, args, label);
    } catch (err) {
      onError(`${label}: ${messageOf(err)}`);
    }
  };
  const clock = new LuaRuntimeClock(invoke, onError);
  // Any new timer or tween is a scheduling edge the room heartbeat can use
  // to wake an idle timer instead of polling.
  clock.onSchedule = onScheduled;

  const enums = new LuaTable();
  enums.set('EasingStyle', enumTable(EASING_STYLES));
  enums.set('EasingDirection', enumTable(EASING_DIRECTIONS));
  enums.set('PlaybackState', enumTable(PLAYBACK_STATES));
  interpreter.setGlobal('Enum', enums);

  const tweenInfo = new LuaTable();
  tweenInfo.set('new', nativeFn('TweenInfo.new', (raw) => {
    const args = stripSelf(tweenInfo, raw);
    const info = new LuaTable();
    info.set('Time', numericOr(args[0], 1));
    info.set('EasingStyle', typeof args[1] === 'string' ? args[1] : 'Quad');
    info.set('EasingDirection', typeof args[2] === 'string' ? args[2] : 'Out');
    info.set('RepeatCount', numericOr(args[3], 0));
    info.set('Reverses', args[4] === true);
    info.set('DelayTime', numericOr(args[5], 0));
    return info;
  }));
  interpreter.setGlobal('TweenInfo', tweenInfo);

  const tweenService = new LuaTable();
  tweenService.set('Create', nativeFn('TweenService.Create', (raw) => {
    const args = stripSelf(tweenService, raw);
    return createTween(clock, invoke, onError, args[0], args[1], args[2]);
  }));
  tweenService.set('GetValue', nativeFn('TweenService.GetValue', (raw) => {
    const args = stripSelf(tweenService, raw);
    return easeValue(args[1], args[2], numericOr(args[0], 0));
  }));
  tweenService.set('SmoothDamp', nativeFn('TweenService.SmoothDamp', (raw) => {
    const args = stripSelf(tweenService, raw);
    return new MultiValue(
      smoothDampLua(
        args[0],
        args[1],
        args[2],
        numericOr(args[3], 0.3),
        numericOr(args[4], Infinity),
        numericOr(args[5], 1 / 60)
      )
    );
  }));
  interpreter.setGlobal('TweenService', tweenService);

  const runService = new LuaTable();
  runService.set('Heartbeat', clock.heartbeatTable);
  runService.set('Stepped', clock.heartbeatTable);
  runService.set('IsServer', true);
  runService.set('IsClient', false);
  runService.set('IsStudio', false);
  interpreter.setGlobal('RunService', runService);

  const task = new LuaTable();
  const queue = (label: string, delay: number, args: LuaValue[]): void => {
    const fn = callable(args[0]);
    if (fn === null) throw new LuaRuntimeError(`${label} expects a function`);
    clock.schedule(delay, fn, args.slice(1), label);
  };
  task.set('spawn', nativeFn('task.spawn', (raw) => {
    queue('task.spawn', 0, stripSelf(task, raw));
    return null;
  }));
  task.set('defer', nativeFn('task.defer', (raw) => {
    queue('task.defer', 0, stripSelf(task, raw));
    return null;
  }));
  task.set('delay', nativeFn('task.delay', (raw) => {
    const args = stripSelf(task, raw);
    const delay = numericOr(args[0], 0);
    if (delay < 0) throw new LuaRuntimeError('task.delay expects a non-negative delay');
    queue('task.delay', delay, args.slice(1));
    return null;
  }));
  task.set('wait', nativeFn('task.wait', () => {
    throw new LuaRuntimeError('task.wait cannot yield on the server; use task.delay or RunService.Heartbeat');
  }));
  interpreter.setGlobal('task', task);

  const http = new LuaTable();
  http.set('JSONEncode', nativeFn('HttpService.JSONEncode', (raw) => {
    const args = stripSelf(http, raw);
    return JSON.stringify(toJS(args[0] ?? null) ?? null);
  }));
  http.set('JSONDecode', nativeFn('HttpService.JSONDecode', (raw) => {
    const args = stripSelf(http, raw);
    try {
      return LuaTable.fromJS(JSON.parse(String(args[0] ?? '')));
    } catch {
      throw new LuaRuntimeError('HttpService:JSONDecode expects valid JSON');
    }
  }));
  http.set('GenerateGUID', nativeFn('HttpService.GenerateGUID', (raw) => {
    const args = stripSelf(http, raw);
    const id = crypto.randomUUID().replace(/-/g, '');
    return args[0] === true ? `{${id}}` : id;
  }));
  interpreter.setGlobal('HttpService', http);

  const playerSignals = installServerPlayersService(interpreter, getPlayers, invoke, onError);

  return {
    clock,
    playerSignals,
    services: { RunService: runService, TweenService: tweenService, HttpService: http, Players: playerSignals.table }
  };
}
