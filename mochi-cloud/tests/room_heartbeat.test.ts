// Idle-aware heartbeat behaviour: no work means no wakeups, and a far-future
// timer is serviced at its boundary without spinning every tick.

import { describe, expect, it } from 'vitest';
import { ServerLuaRuntime } from '../src/services/serverLua';
import { attachRoomHeartbeat } from '../src/do/roomHeartbeat';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Room heartbeat idle awareness', () => {
  it('reports no work until a timer or tween is queued, and wakes on schedule', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    expect(runtime.hasRuntimeWork).toBe(false);
    heartbeat.touch();
    await sleep(40);
    expect(heartbeat.wakeups()).toBe(0);

    const loaded = await runtime.loadScript(`
      task.delay(0.05, function() state.set("fired", true) end)
    `);
    expect(loaded.success).toBe(true);
    expect(runtime.hasRuntimeWork).toBe(true);
    heartbeat.touch();
    await sleep(140);
    expect(runtime.getState('fired')).toBe(true);
    expect(runtime.hasRuntimeWork).toBe(false);
    heartbeat.stop();
  });

  it('stops the timer once the room goes idle and does not wake again', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    await runtime.loadScript(`
      task.delay(0.01, function() state.set("done", 1) end)
    `);
    heartbeat.touch();
    await sleep(80);
    expect(runtime.getState('done')).toBe(1);
    const settled = heartbeat.wakeups();
    await sleep(80);
    expect(heartbeat.wakeups()).toBe(settled);
    heartbeat.stop();
  });

  it('wakes a far-sleeping room when a short timer is scheduled', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    await runtime.loadScript(`
      task.delay(0.6, function() state.set("late", true) end)
      network.OnServerEvent("Near", function()
        task.delay(0.05, function() state.set("near", true) end)
      end)
    `);
    heartbeat.touch();
    await sleep(60);
    // The 600 ms timer is still asleep; the new 50 ms timer must wake it.
    runtime.dispatchServerEvent('p1', 'Near', {});
    await sleep(140);
    expect(runtime.getState('near')).toBe(true);
    expect(runtime.getState('late')).toBeUndefined();
    heartbeat.stop();
  });

  it('re-arms sooner when a nearer far-future timer is queued', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    await runtime.loadScript(`
      task.delay(0.6, function() state.set("late", true) end)
      network.OnServerEvent("Sooner", function()
        task.delay(0.2, function() state.set("sooner", true) end)
      end)
    `);
    heartbeat.touch();
    await sleep(60);
    runtime.dispatchServerEvent('p1', 'Sooner', {});
    await sleep(260);
    expect(runtime.getState('sooner')).toBe(true);
    expect(runtime.getState('late')).toBeUndefined();
    heartbeat.stop();
  });

  it('keeps the base cadence when a Heartbeat listener coexists with a far timer', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    await runtime.loadScript(`
      RunService.Heartbeat:Connect(function(dt) state.set("beating", true) end)
      task.delay(0.6, function() state.set("late", true) end)
    `);
    heartbeat.touch();
    await sleep(140);
    expect(runtime.getState('beating')).toBe(true);
    expect(runtime.getState('late')).toBeUndefined();
    heartbeat.stop();
  });

  it('sleeps until a far-future timer is due instead of polling each tick', async () => {
    const runtime = new ServerLuaRuntime();
    const heartbeat = attachRoomHeartbeat(runtime, 10);
    runtime.setRuntimeScheduledHandler(() => heartbeat.touch());
    await runtime.loadScript(`
      task.delay(0.35, function() state.set("late", true) end)
    `);
    heartbeat.touch();
    await sleep(140);
    // 14 base ticks would have elapsed; far mode should have slept through.
    expect(heartbeat.wakeups()).toBeLessThan(6);
    await sleep(320);
    expect(runtime.getState('late')).toBe(true);
    heartbeat.stop();
  });
});
