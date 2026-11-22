// Lua runtime API for RemoteEvent, RemoteFunction, and BindableEvent nodes.
// Bridges RemoteEvent/RemoteFunction onto the active RuntimeNetworkAdapter while
// BindableEvent dispatches synchronously across scripts in the same session.

import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { lastFunction } from './luaProxyUtils';

export const INVOKE_REPLY_EVENT = '__mochi_invoke_reply';

const bindableListeners = new WeakMap<LiveNode, Set<(...args: unknown[]) => void>>();

function getBindableSet(node: LiveNode): Set<(...args: unknown[]) => void> {
  let set = bindableListeners.get(node);
  if (!set) {
    set = new Set();
    bindableListeners.set(node, set);
  }
  return set;
}

function packArgs(args: unknown[], proxy: Record<string, unknown>): unknown {
  const clean = args[0] === proxy ? args.slice(1) : args;
  if (clean.length === 0) return undefined;
  if (clean.length === 1) return clean[0];
  return clean;
}

/** Attaches RemoteEvent, RemoteFunction, or BindableEvent API onto a live node proxy. */
export function attachRemoteApi(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps
): void {
  if (node.type === 'bindable_event') {
    const listeners = getBindableSet(node);
    const connect = (...args: unknown[]) => {
      const fn = lastFunction(args);
      if (!fn) return { Disconnect: () => undefined };
      listeners.add(fn);
      return { Disconnect: () => { listeners.delete(fn); } };
    };
    proxy.Event = { Connect: connect, connect };
    proxy.Fire = (...args: unknown[]) => {
      const payload = args[0] === proxy ? args.slice(1) : args;
      for (const fn of [...listeners]) {
        try {
          fn(...payload);
        } catch (err) {
          if (node.onError) node.onError(err);
          else console.error(`BindableEvent "${node.name}" handler failed:`, err);
        }
      }
    };
    return;
  }

  if (node.type === 'remote_event') {
    proxy.FireServer = (...args: unknown[]) => {
      deps.network?.fireServer(node.name, packArgs(args, proxy));
    };
    const connect = (...args: unknown[]) => {
      const fn = lastFunction(args);
      if (!fn || !deps.network) return { Disconnect: () => undefined };
      const unsub = deps.network.onClientEvent(node.name, (data) => {
        try {
          fn(data);
        } catch (err) {
          if (node.onError) node.onError(err);
          else console.error(`RemoteEvent "${node.name}" OnClientEvent failed:`, err);
        }
      });
      return { Disconnect: unsub };
    };
    proxy.OnClientEvent = { Connect: connect, connect };
    return;
  }

  if (node.type === 'remote_function') {
    // Yielding invocation is wrapped in pure Lua (`__mochi_wrap_instance`) so
    // `coroutine.yield` never crosses a wasmoon C-call boundary.
    proxy.InvokeServer = () => {
      throw new Error(`RemoteFunction "${node.name}" must be invoked through a wrapped service/Instance handle`);
    };
  }
}
