import { expect, it } from 'vitest';
import { ServerLuaRuntime } from '../src/services/serverLua';
import { extractScriptBundle } from '../src/do/roomScriptBundle';

it('runs a published Luau bundle, including delayed work and authoritative callbacks', async () => {
  const runtime = new ServerLuaRuntime();
  const code = `--!strict
    assert(_VERSION == "Luau" and os == nil and require == nil)
    local b = buffer.create(4)
    buffer.writeu32(b, 0, 0b1010)
    local function identity<T>(x: T): T return x end
    network.OnServerEvent("add", function(player, payload)
      local count = bit32.bor(buffer.readu32(b, 0), identity(payload.value))
      task.delay(0.1, function() state.set(player.id, count) end)
    end)`;
  const manifest = { serverScripts: [{ code }], remoteEvents: [{ name: 'add' }] };
  const bundle = extractScriptBundle('v1', JSON.stringify(manifest))!;
  runtime.setEventAllowlist(bundle.events);
  expect(await runtime.loadScript(bundle.code)).toEqual({ success: true });
  expect(runtime.dispatchServerEvent('p', 'other', {})).toBe(false);
  expect(runtime.dispatchServerEvent('p', 'add', { value: 1 })).toBe(true);
  runtime.advanceRuntime(0.11);
  expect(runtime.getState('p')).toEqual(11);
});

it('enforces the execution budget on callbacks and discards failed registrations', async () => {
  const runtime = new ServerLuaRuntime({}, { maxSteps: 500 });
  const result = await runtime.loadScript('network.OnServerEvent("loop", function() while true do end end)');
  expect(result.success).toBe(true);
  expect(runtime.dispatchServerEvent('p', 'loop', {})).toBe(false);
  expect(runtime.getLogs().at(-1)?.message).toContain('step limit');
  expect((await runtime.loadScript('network.OnServerEvent("bad", function() end) error("stop")')).success).toBe(false);
  expect(runtime.getHandlerNames()).toEqual([]);
});

it('does not execute superseded room loads', async () => {
  const runtime = new ServerLuaRuntime();
  const old = runtime.loadScript('state.set("stale", true)');
  const latest = runtime.loadScript('state.set("current", true)');
  expect((await old).success).toBe(false);
  expect((await latest).success).toBe(true);
  expect(runtime.getAllState()).toEqual({ current: true });
});
