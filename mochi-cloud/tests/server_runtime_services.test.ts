// Authoritative server runtime service tests: TweenService/TweenInfo/Enum,
// RunService.Heartbeat, task scheduling, HttpService JSON, and game:GetService.

import { describe, expect, it } from 'vitest';
import { ServerLuaRuntime } from '../src/services/serverLua';

describe('Server runtime services', () => {
  it('tweens a table on the heartbeat and fires Completed once', async () => {
    const runtime = new ServerLuaRuntime();
    const loaded = await runtime.loadScript(`
      local part = { Transparency = 0 }
      local info = TweenInfo.new(1, Enum.EasingStyle.Linear)
      local tween = game:GetService("TweenService"):Create(part, info, { Transparency = 1 })
      state.set("serviceOk", TweenService == game:GetService("TweenService"))
      state.set("begin", tween.PlaybackState)
      state.set("linearName", Enum.EasingStyle.Linear)

      tween.Completed:Connect(function(playbackState)
        state.set("completedWith", playbackState)
        state.set("final", part.Transparency)
      end)
      tween:Play()
      state.set("playing", tween.PlaybackState)

      task.delay(0.5, function() state.set("half", part.Transparency) end)
      RunService.Heartbeat:Connect(function(dt) state.set("lastDt", dt) end)
      state.set("heartbeatOk", RunService == game:GetService("RunService"))
      state.set("isServer", RunService.IsServer)
    `);
    expect(loaded.success).toBe(true);
    expect(runtime.getState('serviceOk')).toBe(true);
    expect(runtime.getState('heartbeatOk')).toBe(true);
    expect(runtime.getState('isServer')).toBe(true);
    expect(runtime.getState('linearName')).toBe('Linear');
    expect(runtime.getState('begin')).toBe('Begin');
    expect(runtime.getState('playing')).toBe('Playing');

    runtime.advanceRuntime(0.25);
    expect(runtime.getState('half')).toBeUndefined();
    expect(runtime.getState('lastDt')).toBe(0.25);
    runtime.advanceRuntime(0.25);
    expect(runtime.getState('half')).toBeCloseTo(0.5, 5);
    expect(runtime.getState('completedWith')).toBeUndefined();
    runtime.advanceRuntime(0.25);
    runtime.advanceRuntime(0.25);
    expect(runtime.getState('completedWith')).toBe('Completed');
    expect(runtime.getState('final')).toBeCloseTo(1, 5);
    expect(runtime.getState('lastDt')).toBe(0.25);
  });

  it('supports easing, SmoothDamp, JSON, GUIDs, task queues and a clear task.wait boundary', async () => {
    const runtime = new ServerLuaRuntime();
    const loaded = await runtime.loadScript(`
      state.set("linearValue", TweenService:GetValue(0.25, Enum.EasingStyle.Linear))
      state.set("quadIn", TweenService:GetValue(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.In))
      local damped, velocity = TweenService:SmoothDamp(0, 10, 0, 0.3, math.huge, 0.1)
      state.set("damped", damped)
      state.set("velocity", velocity)
      state.set("json", HttpService:JSONEncode({ coins = 5 }))
      local decoded = HttpService:JSONDecode("{\\"level\\":3}")
      state.set("level", decoded.level)
      state.set("guidLen", string.len(HttpService:GenerateGUID()))
      state.set("httpOk", HttpService == game:GetService("HttpService"))
      local ok = pcall(function() task.wait(1) end)
      state.set("waitOk", ok)

      task.spawn(function(value) state.set("spawned", value) end, 7)
      task.defer(function() state.set("deferred", true) end)
      task.delay(0.2, function() state.set("delayed", true) end)
    `);
    expect(loaded.success).toBe(true);
    expect(runtime.getState('linearValue')).toBeCloseTo(0.25, 5);
    expect(runtime.getState('quadIn')).toBeCloseTo(0.25, 5);
    expect(runtime.getState('damped')).toBeGreaterThan(0);
    expect(runtime.getState('velocity')).toBeGreaterThan(0);
    expect(runtime.getState('json')).toBe('{"coins":5}');
    expect(runtime.getState('level')).toBe(3);
    expect(runtime.getState('guidLen')).toBe(32);
    expect(runtime.getState('httpOk')).toBe(true);
    expect(runtime.getState('waitOk')).toBe(false);

    runtime.advanceRuntime(0.1);
    expect(runtime.getState('spawned')).toBe(7);
    expect(runtime.getState('deferred')).toBe(true);
    expect(runtime.getState('delayed')).toBeUndefined();
    runtime.advanceRuntime(0.1);
    expect(runtime.getState('delayed')).toBe(true);
  });

  it('exposes Players with lookup, listing and join/leave signals', async () => {
    const stored: string[] = [];
    const runtime = new ServerLuaRuntime({
      onPlayerDataGet: (playerId, key) => (key === 'coins' ? playerId.length : null),
      onPlayerDataSet: (_playerId, key, value) => {
        stored.push(`${key}=${String(value)}`);
      }
    });
    const loaded = await runtime.loadScript(`
      state.set("playersOk", Players == game:GetService("Players"))
      Players.PlayerAdded:Connect(function(player)
        state.set("joined", player.username)
        state.set("joinedCoins", player.data.get("coins"))
        player.data.set("coins", 42)
      end)
      Players.PlayerRemoving:Connect(function(player)
        state.set("left", player.id)
      end)
      task.delay(0.1, function()
        state.set("count", #Players:GetPlayers())
        state.set("byId", Players:GetPlayerByUserId("u1") ~= nil)
        state.set("byName", Players:GetPlayerByName("alice") ~= nil)
      end)
    `);
    expect(loaded.success).toBe(true);
    expect(runtime.getState('playersOk')).toBe(true);

    runtime.addPlayer({ id: 'u1', username: 'alice' });
    expect(runtime.getState('joined')).toBe('alice');
    expect(runtime.getState('joinedCoins')).toBe(2);
    expect(stored).toEqual(['coins=42']);
    runtime.advanceRuntime(0.1);
    expect(runtime.getState('count')).toBe(1);
    expect(runtime.getState('byId')).toBe(true);
    expect(runtime.getState('byName')).toBe(true);
    runtime.removePlayer('u1');
    expect(runtime.getState('left')).toBe('u1');
  });

  it('handles pause/resume, cancel, tween conflicts and reversing repeats', async () => {
    const runtime = new ServerLuaRuntime();
    const loaded = await runtime.loadScript(`
      local part = { X = 0 }
      local tween = TweenService:Create(part, TweenInfo.new(1, Enum.EasingStyle.Linear), { X = 10 })
      tween.Completed:Connect(function() state.set("resumedFinal", part.X) end)
      tween:Play()
      tween:Pause()
      state.set("paused", tween.PlaybackState)
      task.delay(0.6, function() tween:Resume() end)

      local other = { X = 0 }
      local a = TweenService:Create(other, TweenInfo.new(1, Enum.EasingStyle.Linear), { X = 10 })
      local b = TweenService:Create(other, TweenInfo.new(1, Enum.EasingStyle.Linear), { X = 100 })
      b.Completed:Connect(function() state.set("conflictFinal", other.X) end)
      a:Play()
      b:Play()
      state.set("cancelled", a.PlaybackState)

      local flipping = { Y = 0 }
      local rev = TweenService:Create(flipping,
        TweenInfo.new(0.5, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 1, true, 0),
        { Y = 8 })
      rev.Completed:Connect(function() state.set("reverseFinal", flipping.Y) end)
      rev:Play()
    `);
    expect(loaded.success).toBe(true);
    expect(runtime.getState('paused')).toBe('Paused');
    expect(runtime.getState('cancelled')).toBe('Cancelled');

    runtime.advanceRuntime(0.25);
    runtime.advanceRuntime(0.25);
    expect(runtime.getState('resumedFinal')).toBeUndefined();
    for (let index = 0; index < 8; index += 1) runtime.advanceRuntime(0.25);
    expect(runtime.getState('resumedFinal')).toBeCloseTo(10, 5);
    expect(runtime.getState('conflictFinal')).toBeCloseTo(100, 5);
    expect(runtime.getState('reverseFinal')).toBeCloseTo(0, 5);
  });
});
