// M26 server RemoteFunction (`network.OnServerInvoke`) verification in mochi-cloud.

import { describe, it, expect } from 'vitest';
import { ServerLuaRuntime } from '../src/services/serverLua';

describe('M26 Server RemoteFunction (OnServerInvoke)', () => {
  it('handles network.OnServerInvoke and replies to __mochi_invoke_id envelopes', async () => {
    const replies: Array<{ playerId: string; eventName: string; data: unknown }> = [];
    const runtime = new ServerLuaRuntime({
      onFireClient: (playerId, eventName, data) => replies.push({ playerId, eventName, data })
    });
    runtime.addPlayer({ id: 'p1', username: 'Alice' });

    const loaded = await runtime.loadScript(`
      network.OnServerInvoke("BuyItem", function(player, data)
        if data.qty > 5 then error("too many") end
        return { ok = true, buyer = player.username, total = data.qty * 10 }
      end)
    `);
    expect(loaded.success, loaded.error).toBe(true);

    const direct = runtime.invokeServerFunction('p1', 'BuyItem', { qty: 3 });
    expect(direct).toEqual({
      ok: true,
      value: { ok: true, buyer: 'Alice', total: 30 }
    });

    // Dispatch over the script_rpc correlation envelope used by client RemoteFunction:InvokeServer
    runtime.dispatchServerEvent('p1', 'BuyItem', {
      __mochi_invoke_id: 'rpc_1',
      payload: { qty: 2 }
    });
    runtime.dispatchServerEvent('p1', 'BuyItem', {
      __mochi_invoke_id: 'rpc_2',
      payload: { qty: 9 }
    });

    expect(replies).toEqual([
      {
        playerId: 'p1',
        eventName: '__mochi_invoke_reply',
        data: { id: 'rpc_1', ok: true, value: { ok: true, buyer: 'Alice', total: 20 } }
      },
      {
        playerId: 'p1',
        eventName: '__mochi_invoke_reply',
        data: { id: 'rpc_2', ok: false, error: 'too many' }
      }
    ]);
  });

  it('enforces event allowlist for OnServerInvoke', async () => {
    const runtime = new ServerLuaRuntime();
    runtime.setEventAllowlist(['AllowedFn']);
    await runtime.loadScript(`
      network.OnServerInvoke("SecretFn", function() return 1 end)
    `);
    const blocked = runtime.invokeServerFunction('p1', 'SecretFn', {});
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Undeclared');
  });
});
