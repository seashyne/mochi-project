// Drives the authoritative Lua runtime clock from one Durable Object timer.
// Tweens and deferred tasks keep moving even when nobody sends a message,
// and there is only one timer per room regardless of script count.
//
// The timer is idle-aware: with no work it stops entirely and is restarted on
// the next schedule (a runtime task, a script load, or an explicit touch), so
// an empty room costs zero wakeups. When only far-future timers or tweens are
// queued the timer sleeps until the next boundary instead of polling every
// 50 ms; once work is due again it returns to the base cadence. A schedule
// edge that lands earlier than the armed boundary re-arms it, so a short task
// queued mid-sleep is never held until the old boundary.

import type { ServerLuaRuntime } from '../services/serverLua';

const HEARTBEAT_MS = 50;
const MAX_DELTA_SECONDS = 0.25;
const FAR_MULTIPLIER = 3;

export interface RoomHeartbeat {
  /** Stop and release the timer (room close / test cleanup). */
  stop: () => void;
  /** Ensure the timer runs if there is anything to do. */
  touch: () => void;
  /** Number of timer wakeups so far (test instrumentation). */
  wakeups: () => number;
}

export function attachRoomHeartbeat(runtime: ServerLuaRuntime, intervalMs = HEARTBEAT_MS): RoomHeartbeat {
  let timer: ReturnType<typeof setInterval> | null = null;
  let last = Date.now();
  let wakeups = 0;
  let farMode = false;
  let nextWakeAt = 0;
  const farMs = intervalMs * FAR_MULTIPLIER;

  const clear = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };

  const arm = (ms: number) => {
    const period = Math.max(intervalMs, ms);
    nextWakeAt = Date.now() + period;
    timer = setInterval(tick, period);
    // Node test environments: keep the event loop alive only while work is
    // pending, so an idle room never holds a process open.
    (timer as unknown as { ref?: () => void }).ref?.();
  };

  const tick = () => {
    const now = Date.now();
    const raw = Math.max(0, (now - last) / 1000);
    // A sleeping far-mode timer wakes past one frame's worth of time, so
    // replay the elapsed span in frame-sized steps instead of clamping it.
    const steps = Math.max(1, Math.ceil(raw / MAX_DELTA_SECONDS));
    const dt = Math.min(MAX_DELTA_SECONDS, raw / steps);
    last = now;
    if (!runtime.hasRuntimeWork) {
      clear();
      return;
    }
    wakeups += 1;
    for (let i = 0; i < steps; i += 1) {
      runtime.advanceRuntime(dt);
    }
    if (!runtime.hasRuntimeWork) {
      clear();
      return;
    }
    const due = runtime.nextRuntimeDueIn();
    if (due === null) return;
    const dueMs = Math.max(0, Math.ceil(due * 1000));
    const isFar = dueMs > farMs;
    if (isFar !== farMode) {
      farMode = isFar;
      clear();
      arm(isFar ? dueMs : intervalMs);
    }
  };

  const start = () => {
    if (timer !== null) return;
    // Only jump to far mode when the pending work is actually far out;
    // otherwise stay on the base cadence so normal timers are not delayed.
    const due = runtime.nextRuntimeDueIn();
    const dueMs = due === null ? 0 : Math.max(0, Math.ceil(due * 1000));
    farMode = dueMs > farMs;
    arm(farMode ? dueMs : intervalMs);
  };

  const touch = () => {
    if (!runtime.hasRuntimeWork) {
      clear();
      return;
    }
    if (timer === null) {
      last = Date.now();
      start();
      return;
    }
    if (!farMode) return;
    // Due times are relative to the clock at the last tick (`last`), not to
    // wall-clock now: replaying elapsed time on wake keeps them aligned.
    const due = runtime.nextRuntimeDueIn();
    const dueAt = last + (due === null ? 0 : Math.max(0, Math.ceil(due * 1000)));
    if (dueAt + intervalMs >= nextWakeAt) return;
    const wait = Math.max(intervalMs, dueAt - Date.now());
    farMode = wait > farMs;
    clear();
    arm(wait);
  };

  return {
    stop: clear,
    touch,
    wakeups: () => wakeups
  };
}
