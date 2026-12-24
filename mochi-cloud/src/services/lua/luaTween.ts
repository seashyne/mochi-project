// Tween lifecycle for the authoritative server TweenService: TweenInfo,
// Play/Pause/Resume/Cancel, Completed signal and per-tick interpolation.

import { LuaRuntimeError, LuaTable, nativeFn, type LuaValue } from './luaValues';
import { createServerSignal, type LuaInvoker } from './luaSignal';
import { easeValue } from './luaEasing';
import { cloneLuaValue, lerpLuaValue } from './luaTweenValues';
import type { LuaRuntimeClock } from './luaRuntimeClock';

export interface TweenInfoData {
  time: number;
  style: string;
  direction: string;
  repeatCount: number;
  reverses: boolean;
  delay: number;
}

export interface TweenState {
  table: LuaTable;
  instance: LuaTable;
  goal: LuaTable;
  info: TweenInfoData;
  from: LuaTable | null;
  elapsed: number;
  playbackState: string;
  done: boolean;
  cancelled: boolean;
  cancel: () => void;
  complete: () => void;
}

function fieldNumber(table: LuaTable | null, key: string, fallback: number): number {
  const raw = table?.get(key);
  if (raw === null || raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function fieldString(table: LuaTable | null, key: string, fallback: string): string {
  const raw = table?.get(key);
  return typeof raw === 'string' ? raw : fallback;
}

export function readTweenInfo(value: LuaValue): TweenInfoData {
  const table = value instanceof LuaTable ? value : null;
  return {
    time: Math.max(0, fieldNumber(table, 'Time', 1)),
    style: fieldString(table, 'EasingStyle', 'Quad'),
    direction: fieldString(table, 'EasingDirection', 'Out'),
    repeatCount: fieldNumber(table, 'RepeatCount', 0),
    reverses: table?.get('Reverses') === true,
    delay: Math.max(0, fieldNumber(table, 'DelayTime', 0))
  };
}

export function createTween(
  clock: LuaRuntimeClock,
  invoke: LuaInvoker,
  onError: (message: string) => void,
  instance: LuaValue,
  infoValue: LuaValue,
  goalValue: LuaValue
): LuaTable {
  if (!(instance instanceof LuaTable)) throw new LuaRuntimeError('TweenService:Create expects an instance table');
  if (!(goalValue instanceof LuaTable)) throw new LuaRuntimeError('TweenService:Create expects a goal table');
  const info = readTweenInfo(infoValue);
  const completed = createServerSignal('Tween.Completed', invoke, onError);
  const table = new LuaTable();
  const state: TweenState = {
    table,
    instance,
    goal: goalValue,
    info,
    from: null,
    elapsed: 0,
    playbackState: 'Begin',
    done: false,
    cancelled: false,
    cancel: () => {},
    complete: () => {}
  };

  const sync = () => table.set('PlaybackState', state.playbackState);
  state.cancel = () => {
    state.cancelled = true;
    state.playbackState = 'Cancelled';
    sync();
  };
  state.complete = () => {
    completed.fire([state.playbackState]);
    const callback = infoValue instanceof LuaTable ? infoValue.get('Completed') : null;
    if (callback && typeof callback === 'object' && 'kind' in callback) {
      try {
        invoke(callback, [], 'TweenInfo.Completed');
      } catch (err) {
        onError(`TweenInfo.Completed handler failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  table.set('Instance', instance);
  table.set('TweenInfo', infoValue instanceof LuaTable ? infoValue : new LuaTable());
  table.set('Completed', completed.table);
  table.set('PlaybackState', 'Begin');

  let registered = false;
  table.set('Play', nativeFn('Tween.Play', () => {
    if (state.playbackState === 'Paused') {
      state.playbackState = 'Playing';
      sync();
      return null;
    }
    if (state.playbackState !== 'Begin') return null;
    if (!state.from) {
      const from = new LuaTable();
      for (const key of goalValue.keys()) {
        if (typeof key !== 'string') continue;
        const current = instance.get(key);
        if (current !== null) from.set(key, cloneLuaValue(current));
      }
      state.from = from;
    }
    clock.cancelConflicts(state, instance, goalValue);
    state.playbackState = info.delay > 0 ? 'Delayed' : 'Playing';
    sync();
    if (!registered) {
      clock.addTween(state);
      registered = true;
    }
    return null;
  }));

  table.set('Pause', nativeFn('Tween.Pause', () => {
    if (state.playbackState === 'Playing' || state.playbackState === 'Delayed') {
      state.playbackState = 'Paused';
      sync();
    }
    return null;
  }));
  table.set('Resume', nativeFn('Tween.Resume', () => {
    if (state.playbackState === 'Paused') {
      state.playbackState = 'Playing';
      sync();
    }
    return null;
  }));
  table.set('Cancel', nativeFn('Tween.Cancel', () => {
    state.cancel();
    return null;
  }));
  table.set('Destroy', nativeFn('Tween.Destroy', () => {
    state.cancel();
    return null;
  }));
  return table;
}

/** Advances one tween by dt and fires Completed exactly once at the end. */
export function stepTween(state: TweenState, dt: number): void {
  if (state.playbackState !== 'Playing' && state.playbackState !== 'Delayed') return;
  const info = state.info;
  state.elapsed += dt;
  if (state.elapsed < info.delay) return;
  state.playbackState = 'Playing';
  state.table.set('PlaybackState', 'Playing');

  const legs = info.reverses ? 2 : 1;
  const cycles = info.repeatCount < 0 ? Infinity : Math.floor(info.repeatCount) + 1;
  const total = info.time > 0 ? info.time * legs * cycles : 0;
  const active = state.elapsed - info.delay;

  let progress: number;
  let finished = false;
  if (active >= total) {
    progress = info.reverses ? 0 : 1;
    finished = true;
  } else {
    const cycle = info.time * legs;
    if (cycle <= 0) progress = 1;
    else {
      const raw = (active % cycle) / info.time;
      progress = info.reverses && raw > 1 ? 2 - raw : Math.min(raw, 1);
    }
  }

  const eased = easeValue(info.style, info.direction, progress);
  for (const key of state.goal.keys()) {
    if (typeof key !== 'string') continue;
    const from = state.from?.get(key) ?? null;
    if (from === null) continue;
    state.instance.set(key, lerpLuaValue(from, state.goal.get(key), eased));
  }

  if (finished) {
    state.done = true;
    state.playbackState = 'Completed';
    state.table.set('PlaybackState', 'Completed');
    state.complete();
  }
}
