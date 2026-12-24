// One clock drives every authoritative runtime system: RunService.Heartbeat,
// deferred task callbacks and TweenService tweens. GameRoomDO advances it on a
// single interval, so no per-tween timers or leaked handlers exist.

import { LuaTable, type LuaValue } from './luaValues';
import { createServerSignal, messageOf, type LuaInvoker, type ServerSignal } from './luaSignal';
import { stepTween, type TweenState } from './luaTween';

interface ScheduledTask {
  due: number;
  fn: LuaValue;
  args: LuaValue[];
  label: string;
}

const MAX_DELTA_SECONDS = 0.25;

export class LuaRuntimeClock {
  private readonly tweens: TweenState[] = [];
  private readonly timers: ScheduledTask[] = [];
  private readonly heartbeat: ServerSignal;
  private elapsed = 0;
  /** Hook fired whenever a timer or tween is queued. */
  public onSchedule: () => void = () => {};

  constructor(
    private readonly invoke: LuaInvoker,
    private readonly onError: (message: string) => void = () => {}
  ) {
    this.heartbeat = createServerSignal('RunService.Heartbeat', invoke, onError);
  }

  public get heartbeatTable(): LuaTable {
    return this.heartbeat.table;
  }

  public schedule(delaySeconds: number, fn: LuaValue, args: LuaValue[], label: string): void {
    const delay = Number.isFinite(delaySeconds) ? Math.max(0, delaySeconds) : 0;
    this.timers.push({ due: this.elapsed + delay, fn, args, label });
    this.onSchedule();
  }

  public addTween(tween: TweenState): void {
    this.tweens.push(tween);
    this.onSchedule();
  }

  /** A newer tween on the same property cancels the older one instead of fighting it. */
  public cancelConflicts(except: TweenState, instance: LuaTable, goal: LuaTable): void {
    for (const other of this.tweens) {
      if (other === except || other.instance !== instance || other.done || other.cancelled) continue;
      for (const key of goal.keys()) {
        if (typeof key === 'string' && other.goal.get(key) !== null) {
          other.cancel();
          break;
        }
      }
    }
  }

  /** True when a heartbeat tick would actually do something. */
  public get hasWork(): boolean {
    if (this.heartbeat.listenerCount > 0 || this.timers.length > 0) return true;
    for (const tween of this.tweens) {
      if (!tween.done && !tween.cancelled) return true;
    }
    return false;
  }

  /**
   * Seconds until the next scheduled timer or the end of the nearest running
   * tween. Returns null when nothing is queued, and 0 when a Heartbeat
   * listener is connected (continuous work that must never be slept through).
   * Used by the idle-aware heartbeat so a room with only timers does not
   * spin every 50 ms.
   */
  public nextDueIn(): number | null {
    if (this.heartbeat.listenerCount > 0) return 0;
    let best: number | null = null;
    for (const task of this.timers) {
      const wait = Math.max(0, task.due - this.elapsed);
      best = best === null ? wait : Math.min(best, wait);
    }
    for (const tween of this.tweens) {
      if (tween.done || tween.cancelled) continue;
      if (tween.playbackState !== 'Playing' && tween.playbackState !== 'Delayed') continue;
      // Approximate the frame a single tween would finish on; exact style
      // curves do not change the completion instant.
      const legs = tween.info.reverses ? 2 : 1;
      const cycles = tween.info.repeatCount < 0 ? Infinity : Math.floor(tween.info.repeatCount) + 1;
      const total = tween.info.delay + tween.info.time * legs * cycles;
      const wait = Math.max(0, total - tween.elapsed);
      best = best === null ? wait : Math.min(best, wait);
    }
    return best;
  }

  public advance(dtSeconds: number): void {
    const dt = Math.max(0, Math.min(MAX_DELTA_SECONDS, Number(dtSeconds) || 0));
    this.elapsed += dt;
    this.heartbeat.fire([dt]);

    // Tweens step before timers so a delayed callback sees the world after the
    // frame's motion instead of the one before it.
    for (let index = this.tweens.length - 1; index >= 0; index -= 1) {
      const tween = this.tweens[index];
      if (tween.done || tween.cancelled) {
        this.tweens.splice(index, 1);
        continue;
      }
      try {
        stepTween(tween, dt);
      } catch (err) {
        this.onError(`Tween step failed: ${messageOf(err)}`);
      }
    }

    for (let index = this.timers.length - 1; index >= 0; index -= 1) {
      const task = this.timers[index];
      if (task.due > this.elapsed) continue;
      this.timers.splice(index, 1);
      try {
        this.invoke(task.fn, task.args, task.label);
      } catch (err) {
        this.onError(`${task.label} failed: ${messageOf(err)}`);
      }
    }
  }
}
